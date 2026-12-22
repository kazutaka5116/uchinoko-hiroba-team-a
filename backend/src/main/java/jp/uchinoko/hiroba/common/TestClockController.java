package jp.uchinoko.hiroba.common;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/**
 * テストから、アプリの「今」を指定する API。
 * {@code app.test-api.enabled=true} のときだけ有効になる（E2E の e2e/run.sh と、API テストのプロファイルが指定する）。本番では無効なので 404 になる。
 */
@RestController
@RequestMapping("/api/test/clock")
@ConditionalOnProperty(name = "app.test-api.enabled", havingValue = "true")
public class TestClockController {

    private final AppClock clock;

    public TestClockController(AppClock clock) {
        this.clock = clock;
    }

    public record SetClockRequest(@NotNull OffsetDateTime now) {}

    @PutMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void set(@Valid @RequestBody SetClockRequest req) {
        clock.setNow(req.now().toInstant());
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reset() {
        clock.reset();
    }
}
