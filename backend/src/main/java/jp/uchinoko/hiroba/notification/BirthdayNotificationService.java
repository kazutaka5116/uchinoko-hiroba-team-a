package jp.uchinoko.hiroba.notification;

import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import jp.uchinoko.hiroba.notification.NotificationDtos.BirthdayResponse;
import jp.uchinoko.hiroba.post.PostRepository;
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
    private final PostRepository posts;
    private final Clock clock;

    public BirthdayNotificationService(NotificationRepository notifications, PostRepository posts, Clock clock) {
        this.notifications = notifications;
        this.posts = posts;
        this.clock = clock;
    }

    /** 今日が誕生日の子のお知らせを書き込む。同じ日に何度実行しても、お知らせは重ならない。 */
    public int createForToday() {
        LocalDate today = LocalDate.now(clock);
        return notifications.insertBirthdays(today, today.getMonthValue(), today.getDayOfMonth(), clock.instant());
    }

    /** 飼い主が今日受け取る誕生日のお知らせ。それぞれの子のいちばん新しい投稿の ID も付ける。 */
    @Transactional(readOnly = true)
    public List<BirthdayResponse> listForToday(Long userId) {
        List<Notification> list = notifications.findForUser(userId, NotificationType.BIRTHDAY, LocalDate.now(clock));
        if (list.isEmpty()) {
            return List.of();
        }
        List<Long> petIds =
                list.stream().map(n -> n.getPet().getId()).distinct().toList();
        Map<Long, Long> latestPostIds = new HashMap<>();
        for (Object[] row : posts.findLatestIdsByPetIds(petIds)) {
            latestPostIds.put(((Number) row[0]).longValue(), ((Number) row[1]).longValue());
        }
        return list.stream()
                .map(n -> BirthdayResponse.from(n, latestPostIds.get(n.getPet().getId())))
                .toList();
    }
}
