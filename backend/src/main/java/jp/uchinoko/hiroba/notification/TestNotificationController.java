package jp.uchinoko.hiroba.notification;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/**
 * テストから、0時に行う誕生日のお知らせの書き込みを、今すぐ実行する API。
 * {@code app.test-api.enabled=true} のときだけ有効になる。本番では無効なので 404 になる。
 */
@RestController
@RequestMapping("/api/test/birthday-notifications")
@ConditionalOnProperty(name = "app.test-api.enabled", havingValue = "true")
public class TestNotificationController {

    private final BirthdayNotificationService birthdays;

    public TestNotificationController(BirthdayNotificationService birthdays) {
        this.birthdays = birthdays;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void create() {
        birthdays.createForToday();
    }
}
