package jp.uchinoko.hiroba.notification;

import jp.uchinoko.hiroba.pet.PetDtos.PetSummary;

public final class NotificationDtos {

    private NotificationDtos() {}

    /** 誕生日のお知らせ。今日（日本時間）が誕生日の、フォローしている子。 */
    public record BirthdayResponse(Long id, PetSummary pet) {

        public static BirthdayResponse from(Notification n) {
            return new BirthdayResponse(n.getId(), PetSummary.from(n.getPet()));
        }
    }
}
