@ignore
Feature: 共通：アプリの「今」をシステムの時刻に戻す（テスト用 API）

  # 引数: sessionId
  Scenario:
    Given url baseUrl
    And path '/api/test/clock'
    And cookie JSESSIONID = sessionId
    When method delete
    Then status 204
