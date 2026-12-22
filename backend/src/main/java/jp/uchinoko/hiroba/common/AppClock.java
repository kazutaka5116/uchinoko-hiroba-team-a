package jp.uchinoko.hiroba.common;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.concurrent.atomic.AtomicReference;
import org.springframework.stereotype.Component;

/**
 * アプリの「今」を決める時計。「今日」は日本時間で判定するので、タイムゾーンは Asia/Tokyo にしている。
 * <p>
 * ふだんはシステムの時刻をそのまま返す。テストのときだけ {@link #setNow(Instant)} で「今」をずらせる
 * （{@link TestClockController} から呼ぶ）。ずらしたあとも時間は進むので、続けて作ったデータの時刻は前後が付く。
 * 「今」を使う処理は {@code Instant.now()} ではなく、この時計（{@link Clock} として注入）を使うこと。
 */
@Component
public class AppClock extends Clock {

    public static final ZoneId ZONE = ZoneId.of("Asia/Tokyo");

    private final Clock system;
    private final AtomicReference<Duration> offset = new AtomicReference<>(Duration.ZERO);

    public AppClock() {
        this(Clock.system(ZONE));
    }

    AppClock(Clock system) {
        this.system = system;
    }

    /** 「今」が指定した時刻になるようにずらす */
    public void setNow(Instant now) {
        offset.set(Duration.between(system.instant(), now));
    }

    /** ずらした「今」を、システムの時刻に戻す */
    public void reset() {
        offset.set(Duration.ZERO);
    }

    @Override
    public ZoneId getZone() {
        return ZONE;
    }

    @Override
    public Clock withZone(ZoneId zone) {
        return Clock.offset(system.withZone(zone), offset.get());
    }

    @Override
    public Instant instant() {
        return system.instant().plus(offset.get());
    }
}
