package jp.uchinoko.hiroba.notification;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    /** 飼い主が、ある日に受け取るお知らせ（ペットも一緒に読む）。 */
    @Query("select n from Notification n join fetch n.pet"
            + " where n.user.id = :userId and n.type = :type and n.notifyDate = :date order by n.id")
    List<Notification> findForUser(
            @Param("userId") Long userId, @Param("type") NotificationType type, @Param("date") LocalDate date);

    /**
     * フォローしている子の誕生日のお知らせを、まとめて書き込む。
     * 対象は、誕生日を公開していて、誕生月・日が指定の月・日の子。同じお知らせがすでにあれば書き込まない。
     *
     * @return 書き込んだ件数
     */
    @Modifying
    @Query(
            value = "insert into notifications (user_id, type, pet_id, notify_date, created_at)"
                    + " select f.follower_id, 'BIRTHDAY', p.id, :date, :now"
                    + " from follows f join pets p on p.id = f.pet_id"
                    + " where p.birthday_public and p.birth_month = :month and p.birth_day = :day"
                    + " on conflict do nothing",
            nativeQuery = true)
    int insertBirthdays(
            @Param("date") LocalDate date, @Param("month") int month, @Param("day") int day, @Param("now") Instant now);
}
