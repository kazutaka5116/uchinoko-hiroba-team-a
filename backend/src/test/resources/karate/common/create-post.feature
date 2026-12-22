@ignore
Feature: 共通：写真を投稿する

  # 引数: sessionId, petId, caption（省略可）
  # 戻り値: postId, post
  Scenario:
    * def caption = karate.get('caption', 'ひとこと')
    Given url baseUrl
    And path '/api/posts'
    And cookie JSESSIONID = sessionId
    And multipart field petId = petId
    And multipart field caption = caption
    And multipart file image = { read: 'classpath:karate/files/pet.png', filename: 'pet.png', contentType: 'image/png' }
    When method post
    Then status 201
    * def postId = response.id
    * def post = response
