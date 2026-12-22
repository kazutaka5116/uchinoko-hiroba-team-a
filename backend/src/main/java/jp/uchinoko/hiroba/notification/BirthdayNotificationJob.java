package jp.uchinoko.hiroba.notification;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** 毎日0時（日本時間）に、その日の誕生日のお知らせを書き込む。 */
@Component
public class BirthdayNotificationJob {

    private static final Logger log = LoggerFactory.getLogger(BirthdayNotificationJob.class);

    private final BirthdayNotificationService service;

    public BirthdayNotificationJob(BirthdayNotificationService service) {
        this.service = service;
    }

    @Scheduled(cron = "0 0 0 * * *", zone = "Asia/Tokyo")
    public void run() {
        int count = service.createForToday();
        log.info("誕生日のお知らせを {} 件書き込みました", count);
    }
}
