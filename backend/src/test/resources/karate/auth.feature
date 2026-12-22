@auth
Feature: 認証 API（ユーザー登録・ログイン・ログアウト・自分の情報）

  Background:
    * url baseUrl
    * def register = read('classpath:karate/common/register.feature')
    * def sessionCookie = '#regex JSESSIONID=[0-9A-F]+; Path=/; HttpOnly; SameSite=Lax'

  Scenario: 登録するとログイン状態になり、自分の情報を取得できる
    * def email = 'hana-' + uniq() + '@example.com'
    Given path '/api/auth/register'
    And request { email: '#(email)', password: 'password123', displayName: 'はな' }
    When method post
    Then status 201
    And match response == { id: '#number', email: '#(email)', displayName: 'はな' }
    And match karate.response.header('Set-Cookie') == sessionCookie
    * def sessionId = responseCookies.JSESSIONID.value

    Given path '/api/auth/me'
    And cookie JSESSIONID = sessionId
    When method get
    Then status 200
    And match response == { id: '#number', email: '#(email)', displayName: 'はな' }

  Scenario: 登録では表示名の前後の空白を取り除いて保存する
    * def email = 'trim-' + uniq() + '@example.com'
    Given path '/api/auth/register'
    And request { email: '#(email)', password: 'password123', displayName: '  さくら  ' }
    When method post
    Then status 201
    And match response.displayName == 'さくら'

  Scenario: 登録の入力に誤りがあると 400 になり、項目ごとのメッセージが返る
    Given path '/api/auth/register'
    And request { email: 'bad', password: 'short', displayName: '' }
    When method post
    Then status 400
    And match response ==
      """
      {
        message: '入力内容を確認してください',
        errors: {
          email: '電子メールアドレスとして正しい形式にしてください',
          password: '8 から 100 の間のサイズにしてください',
          displayName: '空白は許可されていません'
        }
      }
      """

  Scenario: 大文字・小文字だけが違うメールアドレスは、登録済みとして 409 になる
    * def user = call register { displayName: 'はな' }
    Given path '/api/auth/register'
    And request { email: '#(user.email.toUpperCase())', password: 'password123', displayName: 'はな2' }
    When method post
    Then status 409
    And match response == { message: 'このメールアドレスはすでに登録されています', errors: {} }

  Scenario: ログインすると自分の情報が返り、セッション Cookie が発行される
    * def user = call register { displayName: 'たろう' }
    * configure cookies = null
    Given path '/api/auth/login'
    And request { email: '#(user.email)', password: 'password123' }
    When method post
    Then status 200
    And match response == { id: '#(user.userId)', email: '#(user.email)', displayName: 'たろう' }
    And match karate.response.header('Set-Cookie') == sessionCookie
    * def sessionId = responseCookies.JSESSIONID.value

    Given path '/api/auth/me'
    And cookie JSESSIONID = sessionId
    When method get
    Then status 200
    And match response.id == user.userId

  Scenario: ログインでは、すでにあるセッションの ID を振り直す
    * def user = call register { displayName: 'ゆき' }
    * configure cookies = null
    # ログインしていない状態でアクセスすると、セッションが作られる
    Given path '/api/auth/me'
    When method get
    Then status 401
    * def before = responseCookies.JSESSIONID.value

    Given path '/api/auth/login'
    And cookie JSESSIONID = before
    And request { email: '#(user.email)', password: 'password123' }
    When method post
    Then status 200
    * def after = responseCookies.JSESSIONID.value
    And match after != before

    # ログインのレスポンスで受け取った Cookie を Karate が自動で送らないように消してから、古い ID で試す
    * configure cookies = null
    Given path '/api/auth/me'
    And cookie JSESSIONID = before
    When method get
    Then status 401

  Scenario: メールアドレスの大文字・小文字を区別せずにログインできる
    * def user = call register { displayName: 'はな' }
    Given path '/api/auth/login'
    And request { email: '#(user.email.toUpperCase())', password: 'password123' }
    When method post
    Then status 200
    And match response.id == user.userId

  Scenario: ログインでパスワードが空だと 400 になる
    Given path '/api/auth/login'
    And request { email: 'someone@example.com', password: '' }
    When method post
    Then status 400
    And match response == { message: '入力内容を確認してください', errors: { password: '空白は許可されていません' } }

  Scenario Outline: <case>は、どちらか区別せずに 401 になる
    * def user = call register { displayName: 'はな' }
    * def email = <email>
    Given path '/api/auth/login'
    And request { email: '#(email)', password: '<password>' }
    When method post
    Then status 401
    And match response == { message: 'メールアドレスまたはパスワードが違います', errors: {} }

    Examples:
      | case                     | email                                     | password       |
      | パスワードが違う         | user.email                                | wrong-password |
      | 登録されていないメールアドレス | 'nobody-' + uniq() + '@example.com' | password123    |

  Scenario: ログアウトするとセッションが無効になり、自分の情報は 401 になる
    * def user = call register { displayName: 'はな' }
    Given path '/api/auth/logout'
    And cookie JSESSIONID = user.sessionId
    When method post
    Then status 204
    And match response == ''

    Given path '/api/auth/me'
    And cookie JSESSIONID = user.sessionId
    When method get
    Then status 401

  Scenario: ログインしていなくても、ログアウトは 204 になる
    * configure cookies = null
    Given path '/api/auth/logout'
    When method post
    Then status 204

  # docs/open-questions.md 4：本文なしで返り、ほかのエラーと形が違う。新しいセッション Cookie も付く
  Scenario: ログインしていないと、自分の情報は本文なしの 401 になり、新しいセッション Cookie が付く
    * configure cookies = null
    Given path '/api/auth/me'
    When method get
    Then status 401
    And match response == ''
    And match karate.response.header('Set-Cookie') == sessionCookie

  # docs/open-questions.md 3：Spring Boot 標準の形で返る
  Scenario Outline: <path> に JSON 以外を送ると、Spring Boot 標準の形で 415 になる
    Given path '<path>'
    And header Content-Type = 'text/plain'
    And request 'hello'
    When method post
    Then status 415
    And match response == { timestamp: '#string', status: 415, error: 'Unsupported Media Type', path: '<path>' }

    Examples:
      | path               |
      | /api/auth/register |
      | /api/auth/login    |

  Scenario: 登録の JSON が壊れていると、Spring Boot 標準の形で 400 になる
    Given path '/api/auth/register'
    And header Content-Type = 'application/json'
    And request '{"email":'
    When method post
    Then status 400
    And match response == { timestamp: '#string', status: 400, error: 'Bad Request', path: '/api/auth/register' }
