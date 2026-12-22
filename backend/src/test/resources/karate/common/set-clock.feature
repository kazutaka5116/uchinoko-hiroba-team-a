@ignore
Feature: 共通：アプリの「今」を指定する（テスト用 API）

  # 引数: sessionId, now（オフセット付きの ISO 8601。例 2027-05-10T12:00:00+09:00）
  Scenario:
    Given url baseUrl
    And path '/api/test/clock'
    And cookie JSESSIONID = sessionId
    And request { now: '#(now)' }
    When method put
    Then status 204
