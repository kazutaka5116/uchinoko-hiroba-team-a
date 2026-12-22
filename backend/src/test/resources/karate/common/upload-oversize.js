// 5MB を超える画像を multipart で送り、{ status, body } を返す。
// Tomcat は 413 を返すと同時に接続を閉じるため、Karate の HTTP クライアントだと送信中に Broken pipe になり、
// レスポンスを受け取れない。JDK の HttpClient はレスポンスを受け取れるので、こちらを使う。
// 引数: path（例 '/api/posts'）, sessionId, fields（画像以外のフォーム項目）, size（画像のバイト数）
function fn(path, sessionId, fields, size) {
  var HttpClient = Java.type('java.net.http.HttpClient');
  var HttpRequest = Java.type('java.net.http.HttpRequest');
  var BodyPublishers = Java.type('java.net.http.HttpRequest.BodyPublishers');
  var BodyHandlers = Java.type('java.net.http.HttpResponse.BodyHandlers');
  var URI = Java.type('java.net.URI');
  var ByteArrayOutputStream = Java.type('java.io.ByteArrayOutputStream');
  var UTF_8 = Java.type('java.nio.charset.StandardCharsets').UTF_8;
  var ByteArray = Java.type('byte[]');

  var boundary = 'karate-' + uniq();
  var out = new ByteArrayOutputStream();
  var write = function (s) { out.writeBytes(new java.lang.String(s).getBytes(UTF_8)); };
  for (var name in fields) {
    write('--' + boundary + '\r\nContent-Disposition: form-data; name="' + name + '"\r\n\r\n' + fields[name] + '\r\n');
  }
  write('--' + boundary + '\r\nContent-Disposition: form-data; name="image"; filename="big.png"\r\nContent-Type: image/png\r\n\r\n');
  out.writeBytes(new ByteArray(size));
  write('\r\n--' + boundary + '--\r\n');

  var request = HttpRequest.newBuilder(URI.create(baseUrl + path))
    .header('Content-Type', 'multipart/form-data; boundary=' + boundary)
    .header('Cookie', 'JSESSIONID=' + sessionId)
    .header('Accept-Language', 'ja')
    .POST(BodyPublishers.ofByteArray(out.toByteArray()))
    .build();
  var response = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build().send(request, BodyHandlers.ofString());
  return { status: response.statusCode(), body: JSON.parse(response.body()) };
}
