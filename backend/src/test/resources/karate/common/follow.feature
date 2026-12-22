@ignore
Feature: 共通：ペットをフォローする

  # 引数: sessionId, petId
  Scenario:
    Given url baseUrl
    And path '/api/pets', petId, 'follow'
    And cookie JSESSIONID = sessionId
    When method put
    Then status 204
