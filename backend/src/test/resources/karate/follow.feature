@follow
Feature: フォロー API

  Background:
    * url baseUrl
    * def register = read('classpath:karate/common/register.feature')
    * def createPet = read('classpath:karate/common/create-pet.feature')
    * def springError = function(status, error, path) { return { timestamp: '#string', status: status, error: error, path: path } }
    * def owner = call register { displayName: 'はな' }
    * def fan = call register { displayName: 'たろう' }
    * def pet = call createPet { sessionId: '#(owner.sessionId)' }

  Scenario: フォローすると、フォロワー数が増え、フォローしているペット一覧に出る
    Given path '/api/pets', pet.petId, 'follow'
    And cookie JSESSIONID = fan.sessionId
    When method put
    Then status 204
    And match response == ''

    Given path '/api/pets', pet.petId
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 200
    And match response contains { followerCount: 1, followedByMe: true }

    Given path '/api/me/following'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 200
    And match response[*].id == [#(pet.petId)]
    And match response[0].followedByMe == true

  Scenario: すでにフォローしているペットをもう一度フォローしても 204 になり、フォロワー数は増えない
    Given path '/api/pets', pet.petId, 'follow'
    And cookie JSESSIONID = fan.sessionId
    When method put
    Then status 204

    Given path '/api/pets', pet.petId, 'follow'
    And cookie JSESSIONID = fan.sessionId
    When method put
    Then status 204

    Given path '/api/pets', pet.petId
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then match response.followerCount == 1

  Scenario: フォローをやめるとフォロワー数が減り、もう一度やめても 204 になる
    Given path '/api/pets', pet.petId, 'follow'
    And cookie JSESSIONID = fan.sessionId
    When method put
    Then status 204

    Given path '/api/pets', pet.petId, 'follow'
    And cookie JSESSIONID = fan.sessionId
    When method delete
    Then status 204

    Given path '/api/pets', pet.petId, 'follow'
    And cookie JSESSIONID = fan.sessionId
    When method delete
    Then status 204

    Given path '/api/pets', pet.petId
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then match response contains { followerCount: 0, followedByMe: false }

    Given path '/api/me/following'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then match response == []

  # docs/open-questions.md 9：並び順は決まっていないので、順番には頼らない
  Scenario: フォローしているペット一覧には、フォローしたペットがすべて含まれる（並び順は決まっていない）
    * def pet2 = call createPet { sessionId: '#(owner.sessionId)' }
    Given path '/api/pets', pet.petId, 'follow'
    And cookie JSESSIONID = fan.sessionId
    When method put
    Then status 204

    Given path '/api/pets', pet2.petId, 'follow'
    And cookie JSESSIONID = fan.sessionId
    When method put
    Then status 204

    Given path '/api/me/following'
    And cookie JSESSIONID = fan.sessionId
    When method get
    Then status 200
    And match response[*].id contains only [#(pet.petId), #(pet2.petId)]

  Scenario: 自分のペットはフォローできず 400 になる
    Given path '/api/pets', pet.petId, 'follow'
    And cookie JSESSIONID = owner.sessionId
    When method put
    Then status 400
    And match response == { message: '自分のペットはフォローできません', errors: {} }

  Scenario: 存在しないペットをフォローすると 404 になる
    Given path '/api/pets/999999999/follow'
    And cookie JSESSIONID = fan.sessionId
    When method put
    Then status 404
    And match response == { message: 'ペットが見つかりません', errors: {} }

  # docs/open-questions.md 5：フォローは 404 なのに、フォロー解除は存在しないペットでも 204
  Scenario: 存在しないペットのフォローをやめても 204 になる
    Given path '/api/pets/999999999/follow'
    And cookie JSESSIONID = fan.sessionId
    When method delete
    Then status 204

  # docs/open-questions.md 10：メモリアルアカウントでもふるまいは変わらない
  Scenario: メモリアルアカウントのペットもフォローできる
    * def memorial = call createPet { sessionId: '#(owner.sessionId)', memorial: true }
    Given path '/api/pets', memorial.petId, 'follow'
    And cookie JSESSIONID = fan.sessionId
    When method put
    Then status 204

  Scenario Outline: フォローの <method> で ID が数値でないと、Spring Boot 標準の形で 400 になる
    Given path '/api/pets/abc/follow'
    And cookie JSESSIONID = fan.sessionId
    When method <method>
    Then status 400
    And match response == springError(400, 'Bad Request', '/api/pets/abc/follow')

    Examples:
      | method |
      | put    |
      | delete |

  Scenario Outline: ログインしていないと、フォローの <method> は本文なしの 401 になる
    * configure cookies = null
    Given path '/api/pets', pet.petId, 'follow'
    When method <method>
    Then status 401
    And match response == ''

    Examples:
      | method |
      | put    |
      | delete |
