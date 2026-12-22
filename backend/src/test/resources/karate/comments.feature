@comments
Feature: コメント API

  Background:
    * url baseUrl
    * def register = read('classpath:karate/common/register.feature')
    * def createPet = read('classpath:karate/common/create-pet.feature')
    * def createPost = read('classpath:karate/common/create-post.feature')
    * def springError = function(status, error, path) { return { timestamp: '#string', status: status, error: error, path: path } }
    * def addComment = function(postId, sessionId, body) { return karate.call('classpath:karate/common/add-comment.feature', { postId: postId, sessionId: sessionId, body: body }) }
    * def owner = call register { displayName: 'はな' }
    * def fan = call register { displayName: 'たろう' }
    * def pet = call createPet { sessionId: '#(owner.sessionId)' }
    * def post = call createPost { sessionId: '#(owner.sessionId)', petId: '#(pet.petId)' }

  Scenario: コメントすると、書いた人の情報付きで返り、投稿のコメント数が増える
    Given path '/api/posts', post.postId, 'comments'
    And cookie JSESSIONID = fan.sessionId
    And request { body: 'いい笑顔！' }
    When method post
    Then status 201
    And match response == { id: '#number', user: { id: '#(fan.userId)', displayName: 'たろう' }, body: 'いい笑顔！', createdAt: '#string', mine: true }

    Given path '/api/posts', post.postId
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then match response.commentCount == 1

  Scenario: コメントの前後の空白は取り除いて保存する
    Given path '/api/posts', post.postId, 'comments'
    And cookie JSESSIONID = fan.sessionId
    And request { body: '  かわいい  ' }
    When method post
    Then status 201
    And match response.body == 'かわいい'

  Scenario: コメント一覧は古い順に返り、mine は見ている人が書いたものだけ true になる
    * def c1 = addComment(post.postId, fan.sessionId, 'ひとつめ')
    * def c2 = addComment(post.postId, owner.sessionId, 'ふたつめ')
    Given path '/api/posts', post.postId, 'comments'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 200
    And match response[*].id == [#(c1.commentId), #(c2.commentId)]
    And match response[*].body == ['ひとつめ', 'ふたつめ']
    And match response[*].mine == [true, false]
    And match response[1].user == { id: '#(owner.userId)', displayName: 'はな' }

  Scenario: コメントがなければ、一覧は空の配列になる
    Given path '/api/posts', post.postId, 'comments'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 200
    And match response == []

  Scenario: コメントは 500 文字まで書け、空や 501 文字だと 400 になる
    * def text500 = karate.repeat(500, function(){ return 'あ' }).join('')
    Given path '/api/posts', post.postId, 'comments'
    And cookie JSESSIONID = fan.sessionId
    And request { body: '#(text500)' }
    When method post
    Then status 201

    Given path '/api/posts', post.postId, 'comments'
    And cookie JSESSIONID = fan.sessionId
    And request { body: '#(text500 + "あ")' }
    When method post
    Then status 400
    And match response == { message: '入力内容を確認してください', errors: { body: '0 から 500 の間のサイズにしてください' } }

    Given path '/api/posts', post.postId, 'comments'
    And cookie JSESSIONID = fan.sessionId
    And request { body: '' }
    When method post
    Then status 400
    And match response == { message: '入力内容を確認してください', errors: { body: '空白は許可されていません' } }

  Scenario: 存在しない投稿には、コメントの一覧も追加も 404 になる
    Given path '/api/posts/999999999/comments'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 404
    And match response == { message: '投稿が見つかりません', errors: {} }

    Given path '/api/posts/999999999/comments'
    And cookie JSESSIONID = fan.sessionId
    And request { body: 'x' }
    When method post
    Then status 404
    And match response == { message: '投稿が見つかりません', errors: {} }

  Scenario: 自分のコメントは削除でき、もう一度削除すると 404 になる
    * def c = addComment(post.postId, fan.sessionId, '消すコメント')
    Given path '/api/posts', post.postId, 'comments', c.commentId
    And cookie JSESSIONID = fan.sessionId
    When method delete
    Then status 204
    And match response == ''

    Given path '/api/posts', post.postId, 'comments'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then match response == []

    Given path '/api/posts', post.postId, 'comments', c.commentId
    And cookie JSESSIONID = fan.sessionId
    When method delete
    Then status 404
    And match response == { message: 'コメントが見つかりません', errors: {} }

  # docs/open-questions.md 10：投稿したペットの飼い主でも、ほかの人のコメントは消せない
  Scenario: 投稿したペットの飼い主でも、ほかの人のコメントは削除できず 403 になる
    * def c = addComment(post.postId, fan.sessionId, 'たろうのコメント')
    Given path '/api/posts', post.postId, 'comments', c.commentId
    And cookie JSESSIONID = owner.sessionId
    When method delete
    Then status 403
    And match response == { message: 'この操作はできません', errors: {} }

  Scenario: コメントを、それが付いていない投稿の ID で削除しようとすると 404 になる
    * def c = addComment(post.postId, fan.sessionId, 'コメント')
    * def anotherPost = call createPost { sessionId: '#(owner.sessionId)', petId: '#(pet.petId)' }
    Given path '/api/posts', anotherPost.postId, 'comments', c.commentId
    And cookie JSESSIONID = fan.sessionId
    When method delete
    Then status 404
    And match response == { message: 'コメントが見つかりません', errors: {} }

  Scenario: 存在しないコメントを削除しようとすると 404 になる
    Given path '/api/posts', post.postId, 'comments', 999999999
    And cookie JSESSIONID = fan.sessionId
    When method delete
    Then status 404
    And match response == { message: 'コメントが見つかりません', errors: {} }

  Scenario Outline: <method> <path> で ID が数値でないと、Spring Boot 標準の形で 400 になる
    Given path '<path>'
    And cookie JSESSIONID = fan.sessionId
    And request { body: 'x' }
    When method <method>
    Then status 400
    And match response == springError(400, 'Bad Request', '<path>')

    Examples:
      | method | path                         |
      | get    | /api/posts/abc/comments      |
      | post   | /api/posts/abc/comments      |
      | delete | /api/posts/abc/comments/abc  |

  # docs/open-questions.md 3
  Scenario: コメントに JSON 以外を送ると、Spring Boot 標準の形で 415 になる
    * def target = '/api/posts/' + post.postId + '/comments'
    Given path target
    And cookie JSESSIONID = fan.sessionId
    And header Content-Type = 'text/plain'
    And request 'hello'
    When method post
    Then status 415
    And match response == springError(415, 'Unsupported Media Type', target)

  Scenario Outline: ログインしていないと <method> <path> は本文なしの 401 になる
    * configure cookies = null
    Given path '<path>'
    And request { body: 'x' }
    When method <method>
    Then status 401
    And match response == ''

    Examples:
      | method | path                     |
      | get    | /api/posts/1/comments    |
      | post   | /api/posts/1/comments    |
      | delete | /api/posts/1/comments/1  |
