@pets
Feature: ペット API（登録・取得・検索・更新・自分のペット一覧）

  Background:
    * url baseUrl
    * def register = read('classpath:karate/common/register.feature')
    * def createPet = read('classpath:karate/common/create-pet.feature')
    * def springError = function(status, error, path) { return { timestamp: '#string', status: status, error: error, path: path } }

  Scenario: 登録すると、画像なし・フォロワー 0・投稿 0 のプロフィールが返る
    * def owner = call register { displayName: 'はな' }
    Given path '/api/pets'
    And cookie JSESSIONID = owner.sessionId
    And request
      """
      {
        name: 'ポチ', species: 'DOG', bio: '柴犬の男の子。ボールを追いかけるのが大好き。',
        birthYear: 2019, birthMonth: 5, birthDay: 10, birthdayPublic: true, memorial: false
      }
      """
    When method post
    Then status 201
    And match response ==
      """
      {
        id: '#number', name: 'ポチ', species: 'DOG', bio: '柴犬の男の子。ボールを追いかけるのが大好き。',
        avatarUrl: null, owner: { id: '#(owner.userId)', displayName: 'はな' },
        birthday: { year: 2019, month: 5, day: 10 }, birthdayPublic: true, memorial: false,
        followerCount: 0, postCount: 0, followedByMe: false, mine: true
      }
      """

  Scenario: 名前と自己紹介は前後の空白を取り除き、空白だけの自己紹介は null になる
    * def owner = call register { displayName: 'はな' }
    Given path '/api/pets'
    And cookie JSESSIONID = owner.sessionId
    And request { name: '  ミケ  ', species: 'CAT', bio: '   ' }
    When method post
    Then status 201
    And match response.name == 'ミケ'
    And match response.bio == null

  Scenario: 年が不明な誕生日を登録できる
    * def owner = call register { displayName: 'はな' }
    Given path '/api/pets'
    And cookie JSESSIONID = owner.sessionId
    And request { name: 'ミケ', species: 'CAT', birthYear: null, birthMonth: 10, birthDay: 3, birthdayPublic: true }
    When method post
    Then status 201
    And match response.birthday == { year: null, month: 10, day: 3 }

  Scenario: 年がなければ 2月29日も登録できる
    * def owner = call register { displayName: 'はな' }
    Given path '/api/pets'
    And cookie JSESSIONID = owner.sessionId
    And request { name: 'うるう', species: 'OTHER', birthMonth: 2, birthDay: 29, birthdayPublic: true }
    When method post
    Then status 201
    And match response.birthday == { year: null, month: 2, day: 29 }

  # docs/open-questions.md 1：DB・エンティティ・画面の初期値は「公開」だが、API で省略すると false になる
  Scenario: birthdayPublic と memorial を省略すると、どちらも false になる
    * def owner = call register { displayName: 'はな' }
    Given path '/api/pets'
    And cookie JSESSIONID = owner.sessionId
    And request { name: 'ポチ', species: 'DOG', birthYear: 2019, birthMonth: 5, birthDay: 10 }
    When method post
    Then status 201
    And match response.birthdayPublic == false
    And match response.memorial == false

  Scenario: 名前が空で種類がないと 400 になり、項目ごとのメッセージが返る
    * def owner = call register { displayName: 'はな' }
    Given path '/api/pets'
    And cookie JSESSIONID = owner.sessionId
    And request { name: '' }
    When method post
    Then status 400
    And match response == { message: '入力内容を確認してください', errors: { name: '空白は許可されていません', species: 'null は許可されていません' } }

  Scenario Outline: 誕生日が<case>と 400 になる
    * def owner = call register { displayName: 'はな' }
    Given path '/api/pets'
    And cookie JSESSIONID = owner.sessionId
    And request { name: 'ポチ', species: 'DOG', birthYear: <year>, birthMonth: <month>, birthDay: <day> }
    When method post
    Then status 400
    And match response == { message: '<message>', errors: {} }

    Examples:
      | case                     | year | month | day  | message                    |
      | 月だけ                   | null | 5     | null | 誕生日は月と日を指定してください |
      | 日だけ                   | null | null  | 10   | 誕生日は月と日を指定してください |
      | 年だけ                   | 2020 | null  | null | 誕生日は月と日を指定してください |
      | 存在しない日付（4月31日） | null | 4     | 31   | 存在しない日付です             |
      | うるう年でない年の2月29日 | 2019 | 2     | 29   | 存在しない日付です             |

  Scenario: 誕生年が 1900 より前だと 400 になる
    * def owner = call register { displayName: 'はな' }
    Given path '/api/pets'
    And cookie JSESSIONID = owner.sessionId
    And request { name: 'ポチ', species: 'DOG', birthYear: 1899, birthMonth: 1, birthDay: 1 }
    When method post
    Then status 400
    And match response == { message: '入力内容を確認してください', errors: { birthYear: '1900 以上の値にしてください' } }

  # docs/open-questions.md 3：Spring Boot 標準の形で返る
  Scenario Outline: 登録で<case>と、Spring Boot 標準の形で 400 になる
    * def owner = call register { displayName: 'はな' }
    Given path '/api/pets'
    And cookie JSESSIONID = owner.sessionId
    And header Content-Type = 'application/json'
    And request '<body>'
    When method post
    Then status 400
    And match response == springError(400, 'Bad Request', '/api/pets')

    Examples:
      | case                | body                               |
      | 種類が定義外の値だ   | {"name":"ポチ","species":"BIRD"}   |
      | JSON が壊れている    | {"name":                           |

  Scenario: 飼い主が見ると mine が true、ほかの人が見ると false になる
    * def owner = call register { displayName: 'はな' }
    * def other = call register { displayName: 'たろう' }
    * def pet = call createPet { sessionId: '#(owner.sessionId)', name: 'ポチ' }
    Given path '/api/pets', pet.petId
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then status 200
    And match response.mine == true

    Given path '/api/pets', pet.petId
    And cookie JSESSIONID = other.sessionId
    When method get
    Then status 200
    And match response contains { id: '#(pet.petId)', name: 'ポチ', owner: { id: '#(owner.userId)', displayName: 'はな' }, mine: false, followedByMe: false }

  Scenario: 誕生日を非公開にすると、ほかの人には null で返り、飼い主には見える
    * def owner = call register { displayName: 'はな' }
    * def other = call register { displayName: 'たろう' }
    Given path '/api/pets'
    And cookie JSESSIONID = owner.sessionId
    And request { name: 'ミケ', species: 'CAT', birthYear: 2020, birthMonth: 10, birthDay: 3, birthdayPublic: false }
    When method post
    Then status 201
    * def petId = response.id

    Given path '/api/pets', petId
    And cookie JSESSIONID = other.sessionId
    When method get
    Then status 200
    And match response.birthday == null
    And match response.birthdayPublic == false

    Given path '/api/pets', petId
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then status 200
    And match response.birthday == { year: 2020, month: 10, day: 3 }

  Scenario: 存在しないペットを取得すると 404 になる
    * def user = call register { displayName: 'はな' }
    Given path '/api/pets/999999999'
    And cookie JSESSIONID = user.sessionId
    When method get
    Then status 404
    And match response == { message: 'ペットが見つかりません', errors: {} }

  Scenario: 名前の部分一致で、大文字・小文字を区別せずに、登録の新しい順に探せる
    * def owner = call register { displayName: 'はな' }
    * def key = uniq()
    * def first = call createPet { sessionId: '#(owner.sessionId)', name: '#("Pochi-" + key)' }
    * def second = call createPet { sessionId: '#(owner.sessionId)', name: '#("pochi-" + key + "-2")' }
    * def unrelated = call createPet { sessionId: '#(owner.sessionId)' }
    Given path '/api/pets'
    And param q = 'POCHI-' + key
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then status 200
    And match response[*].id == [#(second.petId), #(first.petId)]

  Scenario: 検索で q を省略すると、すべてのペットが返る
    * def owner = call register { displayName: 'はな' }
    * def pet = call createPet { sessionId: '#(owner.sessionId)' }
    Given path '/api/pets'
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then status 200
    And match response[*].id contains pet.petId

  Scenario: 見つからなければ空の配列が返る
    * def owner = call register { displayName: 'はな' }
    Given path '/api/pets'
    And param q = 'いないペット-' + uniq()
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then status 200
    And match response == []

  Scenario: 更新はプロフィールを丸ごと置き換え、省略した項目は null（真偽値は false）になる
    * def owner = call register { displayName: 'はな' }
    Given path '/api/pets'
    And cookie JSESSIONID = owner.sessionId
    And request { name: 'ポチ', species: 'DOG', bio: 'もとの自己紹介', birthYear: 2019, birthMonth: 5, birthDay: 10, birthdayPublic: true, memorial: true }
    When method post
    Then status 201
    * def petId = response.id

    Given path '/api/pets', petId
    And cookie JSESSIONID = owner.sessionId
    And request { name: 'ポチ2', species: 'OTHER' }
    When method put
    Then status 200
    And match response contains { id: '#(petId)', name: 'ポチ2', species: 'OTHER', bio: null, birthday: null, birthdayPublic: false, memorial: false, mine: true }

  Scenario: 更新ではプロフィール画像は変わらない
    * def owner = call register { displayName: 'はな' }
    * def pet = call createPet { sessionId: '#(owner.sessionId)' }
    Given path '/api/pets', pet.petId, 'avatar'
    And cookie JSESSIONID = owner.sessionId
    And multipart file image = { read: 'classpath:karate/files/pet.png', filename: 'pet.png', contentType: 'image/png' }
    When method post
    Then status 200
    * def avatarUrl = response.avatarUrl

    Given path '/api/pets', pet.petId
    And cookie JSESSIONID = owner.sessionId
    And request { name: '新しい名前', species: 'DOG' }
    When method put
    Then status 200
    And match response.avatarUrl == avatarUrl

  Scenario: ほかの人のペットは更新できず 403、存在しないペットは 404 になる
    * def owner = call register { displayName: 'はな' }
    * def other = call register { displayName: 'たろう' }
    * def pet = call createPet { sessionId: '#(owner.sessionId)' }
    Given path '/api/pets', pet.petId
    And cookie JSESSIONID = other.sessionId
    And request { name: 'x', species: 'DOG' }
    When method put
    Then status 403
    And match response == { message: 'この操作はできません', errors: {} }

    Given path '/api/pets/999999999'
    And cookie JSESSIONID = other.sessionId
    And request { name: 'x', species: 'DOG' }
    When method put
    Then status 404
    And match response == { message: 'ペットが見つかりません', errors: {} }

  # docs/open-questions.md 10：項目ごとのチェックは 403・404 より先、誕生日の組み合わせのチェックは 403 より後
  Scenario: 更新では、項目ごとのチェックが飼い主の確認より先、誕生日の組み合わせのチェックは後に行われる
    * def owner = call register { displayName: 'はな' }
    * def other = call register { displayName: 'たろう' }
    * def pet = call createPet { sessionId: '#(owner.sessionId)' }
    Given path '/api/pets/999999999'
    And cookie JSESSIONID = other.sessionId
    And request { name: '' }
    When method put
    Then status 400

    Given path '/api/pets', pet.petId
    And cookie JSESSIONID = other.sessionId
    And request { name: '' }
    When method put
    Then status 400

    Given path '/api/pets', pet.petId
    And cookie JSESSIONID = other.sessionId
    And request { name: 'x', species: 'DOG', birthMonth: 5 }
    When method put
    Then status 403

  Scenario: 自分のペット一覧は、登録の古い順に返る
    * def owner = call register { displayName: 'はな' }
    * def first = call createPet { sessionId: '#(owner.sessionId)' }
    * def second = call createPet { sessionId: '#(owner.sessionId)' }
    Given path '/api/me/pets'
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then status 200
    And match response[*].id == [#(first.petId), #(second.petId)]
    And match each response contains { mine: true }

  Scenario: ペットがいなければ、自分のペット一覧は空の配列になる
    * def user = call register { displayName: 'はな' }
    Given path '/api/me/pets'
    And cookie JSESSIONID = user.sessionId
    When method get
    Then status 200
    And match response == []

  Scenario Outline: <method> <path> で ID が数値でないと、Spring Boot 標準の形で 400 になる
    * def user = call register { displayName: 'はな' }
    Given path '<path>'
    And cookie JSESSIONID = user.sessionId
    And request { name: 'x', species: 'DOG' }
    When method <method>
    Then status 400
    And match response == springError(400, 'Bad Request', '<path>')

    Examples:
      | method | path          |
      | get    | /api/pets/abc |
      | put    | /api/pets/abc |

  Scenario Outline: <method> <path> に JSON 以外を送ると、Spring Boot 標準の形で 415 になる
    * def owner = call register { displayName: 'はな' }
    * def pet = call createPet { sessionId: '#(owner.sessionId)' }
    * def target = '<path>'.replace('{id}', pet.petId)
    Given path target
    And cookie JSESSIONID = owner.sessionId
    And header Content-Type = 'text/plain'
    And request 'hello'
    When method <method>
    Then status 415
    And match response == springError(415, 'Unsupported Media Type', target)

    Examples:
      | method | path           |
      | post   | /api/pets      |
      | put    | /api/pets/{id} |

  # docs/open-questions.md 4：本文なしの 401
  Scenario Outline: ログインしていないと <method> <path> は本文なしの 401 になる
    Given path '<path>'
    And request {}
    When method <method>
    Then status 401
    And match response == ''

    Examples:
      | method | path              |
      | get    | /api/pets         |
      | post   | /api/pets         |
      | get    | /api/pets/1       |
      | put    | /api/pets/1       |
      | get    | /api/me/pets      |
      | get    | /api/me/following |
