@likes
Feature: いいね API

  Background:
    * url baseUrl
    * def register = read('classpath:karate/common/register.feature')
    * def createPet = read('classpath:karate/common/create-pet.feature')
    * def createPost = read('classpath:karate/common/create-post.feature')
    * def springError = function(status, error, path) { return { timestamp: '#string', status: status, error: error, path: path } }
    * def owner = call register { displayName: 'はな' }
    * def fan = call register { displayName: 'たろう' }
    * def pet = call createPet { sessionId: '#(owner.sessionId)' }
    * def post = call createPost { sessionId: '#(owner.sessionId)', petId: '#(pet.petId)' }

  Scenario: いいねすると、いいね数が増え、いいねした人には likedByMe が true、ほかの人には false で返る
    Given path '/api/posts', post.postId, 'like'
    And cookie JSESSIONID = fan.sessionId
    When method put
    Then status 204
    And match response == ''

    Given path '/api/posts', post.postId
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then match response contains { likeCount: 1, likedByMe: true }

    Given path '/api/posts', post.postId
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then match response contains { likeCount: 1, likedByMe: false }

  Scenario: すでにいいねした投稿にもう一度いいねしても 204 になり、いいね数は増えない
    Given path '/api/posts', post.postId, 'like'
    And cookie JSESSIONID = fan.sessionId
    When method put
    Then status 204

    Given path '/api/posts', post.postId, 'like'
    And cookie JSESSIONID = fan.sessionId
    When method put
    Then status 204

    Given path '/api/posts', post.postId
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then match response.likeCount == 1

  Scenario: いいねを取り消すといいね数が減り、もう一度取り消しても 204 になる
    Given path '/api/posts', post.postId, 'like'
    And cookie JSESSIONID = fan.sessionId
    When method put
    Then status 204

    Given path '/api/posts', post.postId, 'like'
    And cookie JSESSIONID = fan.sessionId
    When method delete
    Then status 204

    Given path '/api/posts', post.postId, 'like'
    And cookie JSESSIONID = fan.sessionId
    When method delete
    Then status 204

    Given path '/api/posts', post.postId
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then match response contains { likeCount: 0, likedByMe: false }

  Scenario: 自分のペットの投稿にもいいねできる
    Given path '/api/posts', post.postId, 'like'
    And cookie JSESSIONID = owner.sessionId
    When method put
    Then status 204

    Given path '/api/posts', post.postId
    And cookie JSESSIONID = owner.sessionId
    When method get
    Then match response contains { likeCount: 1, likedByMe: true }

  Scenario: いいねの数と likedByMe は、ペットごとの投稿一覧にも反映される
    Given path '/api/posts', post.postId, 'like'
    And cookie JSESSIONID = fan.sessionId
    When method put
    Then status 204

    Given path '/api/pets', pet.petId, 'posts'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then match response[0] contains { id: '#(post.postId)', likeCount: 1, likedByMe: true }

  Scenario: 存在しない投稿にいいねすると 404 になる
    Given path '/api/posts/999999999/like'
    And cookie JSESSIONID = fan.sessionId
    When method put
    Then status 404
    And match response == { message: '投稿が見つかりません', errors: {} }

  # docs/open-questions.md 5：いいねは 404 なのに、取り消しは存在しない投稿でも 204
  Scenario: 存在しない投稿のいいねを取り消しても 204 になる
    Given path '/api/posts/999999999/like'
    And cookie JSESSIONID = fan.sessionId
    When method delete
    Then status 204

  Scenario Outline: いいねの <method> で ID が数値でないと、Spring Boot 標準の形で 400 になる
    Given path '/api/posts/abc/like'
    And cookie JSESSIONID = fan.sessionId
    When method <method>
    Then status 400
    And match response == springError(400, 'Bad Request', '/api/posts/abc/like')

    Examples:
      | method |
      | put    |
      | delete |

  Scenario Outline: ログインしていないと、いいねの <method> は本文なしの 401 になる
    * configure cookies = null
    Given path '/api/posts', post.postId, 'like'
    When method <method>
    Then status 401
    And match response == ''

    Examples:
      | method |
      | put    |
      | delete |
