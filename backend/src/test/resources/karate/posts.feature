@posts
Feature: 投稿 API（投稿・取得・削除・ペットごとの投稿一覧・タイムライン）

  Background:
    * url baseUrl
    * def register = read('classpath:karate/common/register.feature')
    * def createPet = read('classpath:karate/common/create-pet.feature')
    * def createPost = read('classpath:karate/common/create-post.feature')
    * def uploadOversize = read('classpath:karate/common/upload-oversize.js')
    * def springError = function(status, error, path) { return { timestamp: '#string', status: status, error: error, path: path } }
    * def uploadedUrl = '#regex /api/images/[0-9a-f-]{36}\\.(png|jpg|gif|webp)'
    * def png = { read: 'classpath:karate/files/pet.png', filename: 'pet.png', contentType: 'image/png' }
    * def owner = call register { displayName: 'はな' }
    * def other = call register { displayName: 'たろう' }
    * def pet = call createPet { sessionId: '#(owner.sessionId)', name: 'ポチ' }

  Scenario: 投稿すると、いいね・コメントが 0 の投稿が返り、画像を取得できる
    Given path '/api/posts'
    And cookie JSESSIONID = owner.sessionId
    And multipart field petId = pet.petId
    And multipart field caption = '今日もボールあそび！'
    And multipart file image = png
    When method post
    Then status 201
    And match response ==
      """
      {
        id: '#number',
        pet: { id: '#(pet.petId)', name: 'ポチ', species: 'DOG', avatarUrl: null, memorial: false },
        caption: '今日もボールあそび！', imageUrl: '#(uploadedUrl)', createdAt: '#string',
        likeCount: 0, likedByMe: false, commentCount: 0, mine: true
      }
      """
    * def imageUrl = response.imageUrl

    Given path imageUrl
    When method get
    Then status 200
    And match karate.response.header('Content-Type') == 'image/png'

  # docs/open-questions.md 6：形式は Content-Type だけで判断し、中身は確かめない
  Scenario: PNG のデータを image/jpeg として送ると、.jpg として保存され image/jpeg で配信される
    Given path '/api/posts'
    And cookie JSESSIONID = owner.sessionId
    And multipart field petId = pet.petId
    And multipart file image = { read: 'classpath:karate/files/pet.png', filename: 'pet.jpg', contentType: 'image/jpeg' }
    When method post
    Then status 201
    And match response.imageUrl == '#regex .*\\.jpg'
    * def imageUrl = response.imageUrl

    Given path imageUrl
    When method get
    Then status 200
    And match karate.response.header('Content-Type') == 'image/jpeg'

  # docs/open-questions.md 6
  Scenario: 画像でないデータでも、Content-Type が画像なら投稿できる
    Given path '/api/posts'
    And cookie JSESSIONID = owner.sessionId
    And multipart field petId = pet.petId
    And multipart file image = { value: 'これは画像ではない', filename: 'fake.gif', contentType: 'image/gif' }
    When method post
    Then status 201
    And match response.imageUrl == '#regex .*\\.gif'

  Scenario Outline: ひとことが<case>と <expected> として保存される
    Given path '/api/posts'
    And cookie JSESSIONID = owner.sessionId
    And multipart field petId = pet.petId
    And multipart field caption = <caption>
    And multipart file image = png
    When method post
    Then status 201
    And match response.caption == <expected>

    Examples:
      | case             | caption    | expected |
      | 空白だけだ       | ' '        | null     |
      | 前後に空白がある | '  やあ  ' | 'やあ'   |

  Scenario: ひとことを省略すると null になる
    Given path '/api/posts'
    And cookie JSESSIONID = owner.sessionId
    And multipart field petId = pet.petId
    And multipart file image = png
    When method post
    Then status 201
    And match response.caption == null

  Scenario: ひとことは 1000 文字まで投稿でき、1001 文字だと 400 になる
    * def text1000 = karate.repeat(1000, function(){ return 'あ' }).join('')
    Given path '/api/posts'
    And cookie JSESSIONID = owner.sessionId
    And multipart field petId = pet.petId
    And multipart field caption = text1000
    And multipart file image = png
    When method post
    Then status 201

    Given path '/api/posts'
    And cookie JSESSIONID = owner.sessionId
    And multipart field petId = pet.petId
    And multipart field caption = text1000 + 'あ'
    And multipart file image = png
    When method post
    Then status 400
    And match response == { message: 'ひとことは1000文字までです', errors: {} }

  Scenario: 画像を付けずに投稿すると 400 になる
    Given path '/api/posts'
    And cookie JSESSIONID = owner.sessionId
    And multipart field petId = pet.petId
    And multipart field caption = 'x'
    When method post
    Then status 400
    And match response == { message: '画像を選んでください', errors: {} }

  Scenario: 空の画像ファイルを投稿すると 400 になる
    * def emptyFile = 'file:' + Java.type('java.nio.file.Files').createTempFile('empty', '.png')
    Given path '/api/posts'
    And cookie JSESSIONID = owner.sessionId
    And multipart field petId = pet.petId
    And multipart file image = { read: '#(emptyFile)', filename: 'empty.png', contentType: 'image/png' }
    When method post
    Then status 400
    And match response == { message: '画像を選んでください', errors: {} }

  Scenario: JPEG・PNG・GIF・WebP 以外の形式を投稿すると 400 になる
    Given path '/api/posts'
    And cookie JSESSIONID = owner.sessionId
    And multipart field petId = pet.petId
    And multipart file image = { value: 'hello', filename: 'a.txt', contentType: 'text/plain' }
    When method post
    Then status 400
    And match response == { message: 'JPEG・PNG・GIF・WebP の画像を選んでください', errors: {} }

  # docs/open-questions.md 3
  Scenario: petId を付けずに投稿すると、Spring Boot 標準の形で 400 になる
    Given path '/api/posts'
    And cookie JSESSIONID = owner.sessionId
    And multipart field caption = 'x'
    And multipart file image = png
    When method post
    Then status 400
    And match response == springError(400, 'Bad Request', '/api/posts')

  Scenario: ほかの人のペットとしては投稿できず 403、存在しないペットは 404 になる
    Given path '/api/posts'
    And cookie JSESSIONID = other.sessionId
    And multipart field petId = pet.petId
    And multipart file image = png
    When method post
    Then status 403
    And match response == { message: 'この操作はできません', errors: {} }

    Given path '/api/posts'
    And cookie JSESSIONID = other.sessionId
    And multipart field petId = 999999999
    And multipart file image = png
    When method post
    Then status 404
    And match response == { message: 'ペットが見つかりません', errors: {} }

  Scenario: 投稿のチェックは、ペットの存在 → 飼い主か → ひとことの長さ → 画像 の順に行われる
    * def tooLong = karate.repeat(1001, function(){ return 'あ' }).join('')
    # 画像もひとことも不正でも、ペットが存在しなければ 404
    Given path '/api/posts'
    And cookie JSESSIONID = other.sessionId
    And multipart field petId = 999999999
    And multipart field caption = tooLong
    When method post
    Then status 404

    # 画像もひとことも不正でも、飼い主でなければ 403
    Given path '/api/posts'
    And cookie JSESSIONID = other.sessionId
    And multipart field petId = pet.petId
    And multipart field caption = tooLong
    When method post
    Then status 403

    # 画像がなくても、ひとことが長すぎればそちらのメッセージ
    Given path '/api/posts'
    And cookie JSESSIONID = owner.sessionId
    And multipart field petId = pet.petId
    And multipart field caption = tooLong
    When method post
    Then status 400
    And match response.message == 'ひとことは1000文字までです'

  Scenario: 5MB を超える画像を投稿すると 413 になる
    * def result = uploadOversize('/api/posts', owner.sessionId, { petId: pet.petId }, 5 * 1024 * 1024 + 1)
    * match result == { status: 413, body: { message: '画像のサイズは5MBまでです', errors: {} } }

  # docs/open-questions.md 3
  Scenario: 投稿に multipart 以外を送ると、Spring Boot 標準の形で 415 になる
    Given path '/api/posts'
    And cookie JSESSIONID = owner.sessionId
    And request { petId: '#(pet.petId)' }
    When method post
    Then status 415
    And match response == springError(415, 'Unsupported Media Type', '/api/posts')

  # docs/open-questions.md 10：メモリアルアカウントでもふるまいは変わらない
  Scenario: メモリアルアカウントのペットとしても投稿できる
    * def memorial = call createPet { sessionId: '#(owner.sessionId)', memorial: true }
    * def post = call createPost { sessionId: '#(owner.sessionId)', petId: '#(memorial.petId)' }
    * match post.post.pet.memorial == true

  Scenario: 投稿を取得すると、飼い主には mine が true、ほかの人には false で返る
    * def created = call createPost { sessionId: '#(owner.sessionId)', petId: '#(pet.petId)', caption: 'こんにちは' }
    Given path '/api/posts', created.postId
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then status 200
    # docs/open-questions.md 11：作成直後の createdAt はナノ秒まで、取得したものは DB に合わせてマイクロ秒に丸められる（Linux で差が出る）
    And match response == karate.merge(created.post, { createdAt: '#string' })
    * def Instant = Java.type('java.time.Instant')
    * def Duration = Java.type('java.time.Duration')
    * def gapNanos = Duration.between(Instant.parse(created.post.createdAt), Instant.parse(response.createdAt)).abs().toNanos()
    * assert gapNanos < 1000

    Given path '/api/posts', created.postId
    And cookie JSESSIONID = other.sessionId
    When method get
    Then status 200
    And match response contains { id: '#(created.postId)', caption: 'こんにちは', mine: false, likedByMe: false }

  Scenario: 存在しない投稿を取得すると 404 になる
    Given path '/api/posts/999999999'
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then status 404
    And match response == { message: '投稿が見つかりません', errors: {} }

  Scenario: ペットごとの投稿一覧は新しい順に返り、ほかのペットの投稿は含まない
    * def first = call createPost { sessionId: '#(owner.sessionId)', petId: '#(pet.petId)' }
    * def second = call createPost { sessionId: '#(owner.sessionId)', petId: '#(pet.petId)' }
    * def otherPet = call createPet { sessionId: '#(owner.sessionId)' }
    * def unrelated = call createPost { sessionId: '#(owner.sessionId)', petId: '#(otherPet.petId)' }
    Given path '/api/pets', pet.petId, 'posts'
    And cookie JSESSIONID = other.sessionId
    When method get
    Then status 200
    And match response[*].id == [#(second.postId), #(first.postId)]

    Given path '/api/pets', pet.petId
    And cookie JSESSIONID = other.sessionId
    When method get
    Then match response.postCount == 2

  Scenario: 投稿一覧は 1 ページ 20 件で、page が負なら 0 ページ目として扱う
    * def make = function(i){ return karate.call('classpath:karate/common/create-post.feature', { sessionId: owner.sessionId, petId: pet.petId, caption: 'No.' + i }) }
    * def created = karate.repeat(21, make)
    Given path '/api/pets', pet.petId, 'posts'
    And param page = 0
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then status 200
    And match response == '#[20]'
    And match response[0].caption == 'No.20'
    * def page0 = response

    Given path '/api/pets', pet.petId, 'posts'
    And param page = 1
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then status 200
    And match response[*].caption == ['No.0']

    Given path '/api/pets', pet.petId, 'posts'
    And param page = -1
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then status 200
    And match response == page0

  Scenario: 存在しないペットの投稿一覧は 404 になる
    Given path '/api/pets/999999999/posts'
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then status 404
    And match response == { message: 'ペットが見つかりません', errors: {} }

  Scenario: タイムラインには、自分のペットとフォローしているペットの投稿が新しい順に並び、フォローしていないペットの投稿は含まない
    * def followed = call createPet { sessionId: '#(other.sessionId)' }
    * def notFollowed = call createPet { sessionId: '#(other.sessionId)' }
    Given path '/api/pets', followed.petId, 'follow'
    And cookie JSESSIONID = owner.sessionId
    When method put
    Then status 204
    * def p1 = call createPost { sessionId: '#(other.sessionId)', petId: '#(notFollowed.petId)' }
    * def p2 = call createPost { sessionId: '#(owner.sessionId)', petId: '#(pet.petId)' }
    * def p3 = call createPost { sessionId: '#(other.sessionId)', petId: '#(followed.petId)' }

    Given path '/api/timeline'
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then status 200
    And match response[*].id == [#(p3.postId), #(p2.postId)]
    And match response[*].mine == [false, true]

  Scenario: ペットもフォローもない人のタイムラインは空の配列になる
    * def lonely = call register { displayName: 'ゆき' }
    Given path '/api/timeline'
    And cookie JSESSIONID = lonely.sessionId
    When method get
    Then status 200
    And match response == []

  Scenario: 投稿を削除できるのは飼い主だけで、削除するとコメントごと見えなくなる
    * def created = call createPost { sessionId: '#(owner.sessionId)', petId: '#(pet.petId)' }
    Given path '/api/posts', created.postId, 'comments'
    And cookie JSESSIONID = other.sessionId
    And request { body: 'かわいい' }
    When method post
    Then status 201

    Given path '/api/posts', created.postId
    And cookie JSESSIONID = other.sessionId
    When method delete
    Then status 403
    And match response == { message: 'この操作はできません', errors: {} }

    Given path '/api/posts', created.postId
    And cookie JSESSIONID = owner.sessionId
    When method delete
    Then status 204
    And match response == ''

    Given path '/api/posts', created.postId
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then status 404

    Given path '/api/posts', created.postId, 'comments'
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then status 404

    Given path '/api/posts', created.postId
    And cookie JSESSIONID = owner.sessionId
    When method delete
    Then status 404
    And match response == { message: '投稿が見つかりません', errors: {} }

  # docs/open-questions.md 7：画像ファイルは削除されず、ログインなしで取得できる
  Scenario: 投稿を削除しても、その画像はログインなしで取得できる
    * def created = call createPost { sessionId: '#(owner.sessionId)', petId: '#(pet.petId)' }
    Given path '/api/posts', created.postId
    And cookie JSESSIONID = owner.sessionId
    When method delete
    Then status 204

    Given path created.post.imageUrl
    When method get
    Then status 200
    And match karate.response.header('Content-Type') == 'image/png'

  Scenario Outline: <method> <path> で ID や page が数値でないと、Spring Boot 標準の形で 400 になる
    Given path '<path>'
    And params <params>
    And cookie JSESSIONID = owner.sessionId
    When method <method>
    Then status 400
    And match response == springError(400, 'Bad Request', '<path>')

    Examples:
      | method | path                 | params          |
      | get    | /api/posts/abc       | {}              |
      | delete | /api/posts/abc       | {}              |
      | get    | /api/pets/abc/posts  | {}              |
      | get    | /api/pets/1/posts    | { page: 'abc' } |
      | get    | /api/timeline        | { page: 'abc' } |

  Scenario Outline: ログインしていないと <method> <path> は本文なしの 401 になる
    * configure cookies = null
    Given path '<path>'
    When method <method>
    Then status 401
    And match response == ''

    Examples:
      | method | path              |
      | get    | /api/timeline     |
      | get    | /api/pets/1/posts |
      | post   | /api/posts        |
      | get    | /api/posts/1      |
      | delete | /api/posts/1      |
