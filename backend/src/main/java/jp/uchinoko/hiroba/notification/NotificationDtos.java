package jp.uchinoko.hiroba.notification;

import jp.uchinoko.hiroba.pet.PetDtos.PetSummary;

public final class NotificationDtos {

    private NotificationDtos() {}

    /**
     * 誕生日のお知らせ。今日（日本時間）が誕生日の、フォローしている子。
     * latestPostId は、その子のいちばん新しい投稿の ID（お祝いコメントを書きに行く先）。投稿がなければ null。
     */
    public record BirthdayResponse(Long id, PetSummary pet, Long latestPostId) {

        public static BirthdayResponse from(Notification n, Long latestPostId) {
            return new BirthdayResponse(n.getId(), PetSummary.from(n.getPet()), latestPostId);
        }
    }
}
