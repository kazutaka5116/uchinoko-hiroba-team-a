package jp.uchinoko.hiroba.notification;

import java.util.List;
import jp.uchinoko.hiroba.auth.AuthUser;
import jp.uchinoko.hiroba.notification.NotificationDtos.BirthdayResponse;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
public class NotificationController {

    private final BirthdayNotificationService birthdays;

    public NotificationController(BirthdayNotificationService birthdays) {
        this.birthdays = birthdays;
    }

    /** 今日（日本時間）が誕生日の、フォローしている子のお知らせ。 */
    @GetMapping("/api/me/following/birthdays")
    public List<BirthdayResponse> birthdays(@AuthenticationPrincipal AuthUser me) {
        return birthdays.listForToday(me.getId());
    }
}
