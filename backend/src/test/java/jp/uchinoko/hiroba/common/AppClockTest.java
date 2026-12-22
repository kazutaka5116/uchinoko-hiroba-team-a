package jp.uchinoko.hiroba.common;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class AppClockTest {

    private static final Instant SYSTEM_NOW = Instant.parse("2026-12-22T03:00:00Z");

    private final AppClock clock = new AppClock(Clock.fixed(SYSTEM_NOW, ZoneOffset.UTC));

    @Test
    void 今日は日本時間で決まり_UTCではまだ前日でも日本時間の0時を過ぎれば翌日になる() {
        clock.setNow(Instant.parse("2027-05-10T15:00:00Z")); // 日本時間 2027-05-11 00:00
        assertEquals(LocalDate.of(2027, 5, 11), LocalDate.now(clock));
    }

    @Test
    void 日本時間の23時59分はまだ当日である() {
        clock.setNow(Instant.parse("2027-05-10T14:59:59Z")); // 日本時間 2027-05-10 23:59:59
        assertEquals(LocalDate.of(2027, 5, 10), LocalDate.now(clock));
    }

    @Test
    void ずらさなければシステムの時刻を返す() {
        assertEquals(SYSTEM_NOW, clock.instant());
    }

    @Test
    void ずらしたあとも_システムの時刻が進んだ分だけ今も進む() {
        Instant[] systemNow = {SYSTEM_NOW};
        Clock system = new Clock() {
            @Override
            public ZoneId getZone() {
                return ZoneOffset.UTC;
            }

            @Override
            public Clock withZone(ZoneId zone) {
                return this;
            }

            @Override
            public Instant instant() {
                return systemNow[0];
            }
        };
        AppClock moving = new AppClock(system);
        moving.setNow(Instant.parse("2027-05-10T03:00:00Z"));
        systemNow[0] = SYSTEM_NOW.plus(Duration.ofSeconds(5));
        assertEquals(Instant.parse("2027-05-10T03:00:05Z"), moving.instant());
    }

    @Test
    void 戻すとシステムの時刻に戻る() {
        clock.setNow(Instant.parse("2027-05-10T03:00:00Z"));
        clock.reset();
        assertEquals(SYSTEM_NOW, clock.instant());
    }
}
