@images
Feature: 画像 API（プロフィール画像の設定・画像の配信）

  Background:
    * url baseUrl
    * def register = read('classpath:karate/common/register.feature')
    * def createPet = read('classpath:karate/common/create-pet.feature')
    * def uploadOversize = read('classpath:karate/common/upload-oversize.js')
    * def springError = function(status, error, path) { return { timestamp: '#string', status: status, error: error, path: path } }
    * def png = { read: 'classpath:karate/files/pet.png', filename: 'pet.png', contentType: 'image/png' }
    * def owner = call register { displayName: 'はな' }
    * def other = call register { displayName: 'たろう' }
    * def pet = call createPet { sessionId: '#(owner.sessionId)', name: 'ポチ' }

  Scenario: プロフィール画像を設定すると、アップロードした画像の URL が返り、ログインなしで 7 日間キャッシュできる画像として取得できる
    Given path '/api/pets', pet.petId, 'avatar'
    And cookie JSESSIONID = owner.sessionId
    And multipart file image = png
    When method post
    Then status 200
    And match response contains { id: '#(pet.petId)', name: 'ポチ', avatarUrl: '#regex /api/images/[0-9a-f-]{36}\\.png', mine: true }
    * def avatarUrl = response.avatarUrl

    Given path avatarUrl
    When method get
    Then status 200
    And match karate.response.header('Content-Type') == 'image/png'
    And match karate.response.header('Cache-Control') == 'max-age=604800'
    And match responseBytes == read('classpath:karate/files/pet.png')

  Scenario: プロフィール画像は、投稿に付くペットの情報にも反映される
    Given path '/api/pets', pet.petId, 'avatar'
    And cookie JSESSIONID = owner.sessionId
    And multipart file image = png
    When method post
    Then status 200
    * def avatarUrl = response.avatarUrl
    * def post = call read('classpath:karate/common/create-post.feature') { sessionId: '#(owner.sessionId)', petId: '#(pet.petId)' }
    * match post.post.pet.avatarUrl == avatarUrl

  # docs/open-questions.md 7：差し替え前の画像ファイルは削除されない
  Scenario: プロフィール画像を差し替えても、前の画像は取得できる
    Given path '/api/pets', pet.petId, 'avatar'
    And cookie JSESSIONID = owner.sessionId
    And multipart file image = png
    When method post
    Then status 200
    * def oldUrl = response.avatarUrl

    Given path '/api/pets', pet.petId, 'avatar'
    And cookie JSESSIONID = owner.sessionId
    And multipart file image = png
    When method post
    Then status 200
    And match response.avatarUrl != oldUrl

    Given path oldUrl
    When method get
    Then status 200

  Scenario: JPEG・PNG・GIF・WebP 以外の形式は 400 になる
    Given path '/api/pets', pet.petId, 'avatar'
    And cookie JSESSIONID = owner.sessionId
    And multipart file image = { value: 'hello', filename: 'a.txt', contentType: 'text/plain' }
    When method post
    Then status 400
    And match response == { message: 'JPEG・PNG・GIF・WebP の画像を選んでください', errors: {} }

  Scenario: 空の画像ファイルは 400 になる
    * def emptyFile = 'file:' + Java.type('java.nio.file.Files').createTempFile('empty', '.png')
    Given path '/api/pets', pet.petId, 'avatar'
    And cookie JSESSIONID = owner.sessionId
    And multipart file image = { read: '#(emptyFile)', filename: 'empty.png', contentType: 'image/png' }
    When method post
    Then status 400
    And match response == { message: '画像を選んでください', errors: {} }

  # docs/open-questions.md 3
  Scenario: image 項目がないと、Spring Boot 標準の形で 400 になる
    * def target = '/api/pets/' + pet.petId + '/avatar'
    Given path target
    And cookie JSESSIONID = owner.sessionId
    And multipart field other = 'x'
    When method post
    Then status 400
    And match response == springError(400, 'Bad Request', target)

  Scenario: ほかの人のペットには設定できず 403、存在しないペットは 404 になる
    Given path '/api/pets', pet.petId, 'avatar'
    And cookie JSESSIONID = other.sessionId
    And multipart file image = png
    When method post
    Then status 403
    And match response == { message: 'この操作はできません', errors: {} }

    Given path '/api/pets/999999999/avatar'
    And cookie JSESSIONID = other.sessionId
    And multipart file image = png
    When method post
    Then status 404
    And match response == { message: 'ペットが見つかりません', errors: {} }

  Scenario: 5MB を超える画像は 413 になる
    * def result = uploadOversize('/api/pets/' + pet.petId + '/avatar', owner.sessionId, {}, 5 * 1024 * 1024 + 1)
    * match result == { status: 413, body: { message: '画像のサイズは5MBまでです', errors: {} } }

  Scenario: ID が数値でないと、Spring Boot 標準の形で 400 になる
    Given path '/api/pets/abc/avatar'
    And cookie JSESSIONID = owner.sessionId
    And multipart file image = png
    When method post
    Then status 400
    And match response == springError(400, 'Bad Request', '/api/pets/abc/avatar')

  # docs/open-questions.md 3
  Scenario: multipart 以外を送ると、Spring Boot 標準の形で 415 になる
    * def target = '/api/pets/' + pet.petId + '/avatar'
    Given path target
    And cookie JSESSIONID = owner.sessionId
    And request {}
    When method post
    Then status 415
    And match response == springError(415, 'Unsupported Media Type', target)

  Scenario: ログインしていないと、プロフィール画像の設定は本文なしの 401 になる
    * configure cookies = null
    Given path '/api/pets', pet.petId, 'avatar'
    And multipart file image = png
    When method post
    Then status 401
    And match response == ''

  Scenario: キーが seed- で始まる画像は、サンプルデータ用の SVG としてログインなしで取得できる
    Given path '/api/images/seed-avatar-pochi.svg'
    When method get
    Then status 200
    And match karate.response.header('Content-Type') == 'image/svg+xml'
    And match response contains '<svg'

  Scenario Outline: 画像のキーが<case>と 404 になる
    Given path '/api/images/<key>'
    When method get
    Then status 404
    And match response == { message: '画像が見つかりません', errors: {} }

    Examples:
      | case                   | key            |
      | 存在しないファイルだ   | nope.jpg       |
      | 英数字以外で始まる     | .hidden        |
      | 使えない文字を含む     | bad~key.png    |

  # docs/open-questions.md 2：ログインなしで使えるのは GET だけ
  Scenario: 画像に HEAD で問い合わせると、ログインしていない場合は 401、ログインしていれば 200 になる
    * configure cookies = null
    Given path '/api/images/seed-avatar-pochi.svg'
    When method head
    Then status 401

    * configure cookies = null
    Given path '/api/images/seed-avatar-pochi.svg'
    And cookie JSESSIONID = owner.sessionId
    When method head
    Then status 200
