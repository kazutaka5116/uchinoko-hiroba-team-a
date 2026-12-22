package jp.uchinoko.hiroba.notification;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import jp.uchinoko.hiroba.notification.NotificationDtos.BirthdayResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 誕生日のお知らせ。毎日0時（日本時間）に、その日が誕生日の子のお知らせを、フォローしている飼い主ごとに書き込む。
 * 「今日」は {@link jp.uchinoko.hiroba.common.AppClock}（日本時間）で決める。
 */
@Service
@Transactional
public class BirthdayNotificationService {

    private final NotificationRepository notifications;
    private final Clock clock;

    public BirthdayNotificationService(NotificationRepository notifications, Clock clock) {
        this.notifications = notifications;
        this.clock = clock;
    }

    /** 今日が誕生日の子のお知らせを書き込む。同じ日に何度実行しても、お知らせは重ならない。 */
    public int createForToday() {
        LocalDate today = LocalDate.now(clock);
        return notifications.insertBirthdays(today, today.getMonthValue(), today.getDayOfMonth(), clock.instant());
    }

    /** 飼い主が今日受け取る誕生日のお知らせ。 */
    @Transactional(readOnly = true)
    public List<BirthdayResponse> listForToday(Long userId) {
        return notifications.findForUser(userId, NotificationType.BIRTHDAY, LocalDate.now(clock)).stream()
                .map(BirthdayResponse::from)
                .toList();
    }
}
