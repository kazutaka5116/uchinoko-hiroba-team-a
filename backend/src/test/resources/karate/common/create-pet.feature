@ignore
Feature: 共通：ペットを登録する

  # 引数: sessionId, name（省略するとユニークな名前）, species（省略すると DOG）, memorial（省略すると false）
  # 戻り値: petId, pet, name
  Scenario:
    * def name = karate.get('name', 'ペット-' + uniq())
    * def species = karate.get('species', 'DOG')
    * def memorial = karate.get('memorial', false)
    Given url baseUrl
    And path '/api/pets'
    And cookie JSESSIONID = sessionId
    And request { name: '#(name)', species: '#(species)', birthdayPublic: true, memorial: '#(memorial)' }
    When method post
    Then status 201
    * def petId = response.id
    * def pet = response
