@ignore
Feature: 共通：誕生日つきのペットを登録する

  # 引数: sessionId, name, birthMonth, birthDay, birthdayPublic, birthYear（省略すると 2020）
  # 戻り値: petId
  Scenario:
    * def birthYear = karate.get('birthYear', 2020)
    Given url baseUrl
    And path '/api/pets'
    And cookie JSESSIONID = sessionId
    And request { name: '#(name)', species: 'DOG', birthYear: '#(birthYear)', birthMonth: '#(birthMonth)', birthDay: '#(birthDay)', birthdayPublic: '#(birthdayPublic)', memorial: false }
    When method post
    Then status 201
    * def petId = response.id
