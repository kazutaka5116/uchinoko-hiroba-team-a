# サーバー全体の時計を変えるので、このファイルのシナリオは並列に動かさない（ほかのファイルとは並列に動く）
@birthdays @parallel=false
Feature: 誕生日のお知らせ API

  # お知らせは毎日0時（日本時間）に通知テーブルへ書き込む（docs/adr/0001-birthday-notification-storage.md）。
  # テストでは、テスト用 API で「今」を指定し（PUT /api/test/clock）、0時の書き込みを実行してから（POST /api/test/birthday-notifications）、
  # 一覧（GET /api/me/following/birthdays）を見る。
  # 画面での確かめは e2e/features/birthday-notification.feature。

  Background:
    * url baseUrl
    * def register = read('classpath:karate/common/register.feature')
    * def setNow = read('classpath:karate/common/set-clock.feature')
    * def owner = call register { displayName: 'さぶろう' }
    * def fan = call register { displayName: 'じろう' }
    * configure afterScenario = function(){ karate.call('classpath:karate/common/reset-clock.feature', { sessionId: fan.sessionId }) }
    * def createPet =
      """
      function(name, month, day, birthdayPublic) {
        var res = karate.call('classpath:karate/common/create-birthday-pet.feature',
          { sessionId: owner.sessionId, name: name, birthMonth: month, birthDay: day, birthdayPublic: birthdayPublic });
        return res.petId;
      }
      """
    * def follow =
      """
      function(petId) {
        karate.call('classpath:karate/common/follow.feature', { sessionId: fan.sessionId, petId: petId });
      }
      """
    * def name = 'モモ-' + uniq()

  Scenario: フォローしていて誕生日が公開されている子は、今日（日本時間）が誕生日なら一覧に出る（投稿がなければ latestPostId は null）
    * call setNow { sessionId: '#(fan.sessionId)', now: '2027-05-10T12:00:00+09:00' }
    * def petId = createPet(name, 5, 10, true)
    * follow(petId)

    Given path '/api/test/birthday-notifications'
    And cookie JSESSIONID = fan.sessionId
    When method post
    Then status 204

    Given path '/api/me/following/birthdays'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 200
    And match response == [{ id: '#number', pet: { id: '#(petId)', name: '#(name)', species: 'DOG', avatarUrl: null, memorial: false }, latestPostId: null }]

  Scenario: フォローしていない子は、今日が誕生日でも一覧に出ない
    * call setNow { sessionId: '#(fan.sessionId)', now: '2027-05-10T12:00:00+09:00' }
    * def petId = createPet(name, 5, 10, true)

    Given path '/api/test/birthday-notifications'
    And cookie JSESSIONID = fan.sessionId
    When method post
    Then status 204

    Given path '/api/me/following/birthdays'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 200
    And match response == []

  Scenario: 誕生日が非公開の子は、フォローしていて今日が誕生日でも一覧に出ない
    * call setNow { sessionId: '#(fan.sessionId)', now: '2027-05-10T12:00:00+09:00' }
    * def petId = createPet(name, 5, 10, false)
    * follow(petId)

    Given path '/api/test/birthday-notifications'
    And cookie JSESSIONID = fan.sessionId
    When method post
    Then status 204

    Given path '/api/me/following/birthdays'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 200
    And match response == []

  Scenario: 誕生日の翌日には一覧に出ない
    * call setNow { sessionId: '#(fan.sessionId)', now: '2027-05-11T12:00:00+09:00' }
    * def petId = createPet(name, 5, 10, true)
    * follow(petId)

    Given path '/api/test/birthday-notifications'
    And cookie JSESSIONID = fan.sessionId
    When method post
    Then status 204

    Given path '/api/me/following/birthdays'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 200
    And match response == []

  Scenario: 誕生日に書き込んだお知らせは、翌日になったら一覧に出ない
    * call setNow { sessionId: '#(fan.sessionId)', now: '2027-05-10T12:00:00+09:00' }
    * def petId = createPet(name, 5, 10, true)
    * follow(petId)

    Given path '/api/test/birthday-notifications'
    And cookie JSESSIONID = fan.sessionId
    When method post
    Then status 204

    * call setNow { sessionId: '#(fan.sessionId)', now: '2027-05-11T12:00:00+09:00' }
    Given path '/api/me/following/birthdays'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 200
    And match response == []

  Scenario: 日本時間で誕生日になったら、UTC ではまだ前日でも一覧に出る
    # 日本時間 2027-05-10 00:00 は、UTC では 2027-05-09 15:00
    * call setNow { sessionId: '#(fan.sessionId)', now: '2027-05-10T00:00:00+09:00' }
    * def petId = createPet(name, 5, 10, true)
    * follow(petId)

    Given path '/api/test/birthday-notifications'
    And cookie JSESSIONID = fan.sessionId
    When method post
    Then status 204

    Given path '/api/me/following/birthdays'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 200
    And match response[*].pet.id == [#(petId)]

  Scenario: 日本時間で誕生日の翌日になったら、UTC ではまだ誕生日でも一覧に出ない
    # 日本時間 2027-05-11 00:00 は、UTC では 2027-05-10 15:00
    * call setNow { sessionId: '#(fan.sessionId)', now: '2027-05-11T00:00:00+09:00' }
    * def petId = createPet(name, 5, 10, true)
    * follow(petId)

    Given path '/api/test/birthday-notifications'
    And cookie JSESSIONID = fan.sessionId
    When method post
    Then status 204

    Given path '/api/me/following/birthdays'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 200
    And match response == []

  Scenario: 同じ日に書き込みを2回実行しても、お知らせは1件だけになる
    * call setNow { sessionId: '#(fan.sessionId)', now: '2027-05-10T12:00:00+09:00' }
    * def petId = createPet(name, 5, 10, true)
    * follow(petId)

    Given path '/api/test/birthday-notifications'
    And cookie JSESSIONID = fan.sessionId
    When method post
    Then status 204

    Given path '/api/test/birthday-notifications'
    And cookie JSESSIONID = fan.sessionId
    When method post
    Then status 204

    Given path '/api/me/following/birthdays'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 200
    And match response[*].pet.id == [#(petId)]

  Scenario: 投稿がある子は、いちばん新しい投稿の ID が latestPostId に入る
    * call setNow { sessionId: '#(fan.sessionId)', now: '2027-05-10T12:00:00+09:00' }
    * def petId = createPet(name, 5, 10, true)
    * follow(petId)
    * def createPost = read('classpath:karate/common/create-post.feature')
    * def first = call createPost { sessionId: '#(owner.sessionId)', petId: '#(petId)', caption: 'はじめてのおさんぽ' }
    * def latest = call createPost { sessionId: '#(owner.sessionId)', petId: '#(petId)', caption: 'きのうのおやつ' }

    Given path '/api/test/birthday-notifications'
    And cookie JSESSIONID = fan.sessionId
    When method post
    Then status 204

    Given path '/api/me/following/birthdays'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 200
    And match response[*].pet.id == [#(petId)]
    And match response[0].latestPostId == latest.postId

  Scenario: 誕生日の子が複数いても、それぞれの子のいちばん新しい投稿の ID が入る
    * call setNow { sessionId: '#(fan.sessionId)', now: '2027-05-10T12:00:00+09:00' }
    * def momo = createPet(name, 5, 10, true)
    * def sora = createPet('ソラ-' + uniq(), 5, 10, true)
    * follow(momo)
    * follow(sora)
    * def createPost = read('classpath:karate/common/create-post.feature')
    * def momoPost = call createPost { sessionId: '#(owner.sessionId)', petId: '#(momo)' }
    * def soraPost = call createPost { sessionId: '#(owner.sessionId)', petId: '#(sora)' }

    Given path '/api/test/birthday-notifications'
    And cookie JSESSIONID = fan.sessionId
    When method post
    Then status 204

    Given path '/api/me/following/birthdays'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 200
    And match response contains deep { pet: { id: '#(momo)' }, latestPostId: '#(momoPost.postId)' }
    And match response contains deep { pet: { id: '#(sora)' }, latestPostId: '#(soraPost.postId)' }

  Scenario: ログインしていないと 401 になる
    Given path '/api/me/following/birthdays'
    When method get
    Then status 401
    And match response == ''
