package jp.uchinoko.hiroba.notification;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import jp.uchinoko.hiroba.pet.Pet;
import jp.uchinoko.hiroba.user.User;

/** 飼い主へのお知らせ。毎日0時（日本時間）に、その日に知らせるものを書き込む。 */
@Entity
@Table(name = "notifications")
public class Notification {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** お知らせを受け取る飼い主。 */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id")
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private NotificationType type;

    /** お知らせの対象のペット。 */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "pet_id")
    private Pet pet;

    /** 知らせる日（日本時間の日付）。 */
    @Column(name = "notify_date", nullable = false)
    private LocalDate notifyDate;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected Notification() {}

    public Long getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public NotificationType getType() {
        return type;
    }

    public Pet getPet() {
        return pet;
    }

    public LocalDate getNotifyDate() {
        return notifyDate;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
