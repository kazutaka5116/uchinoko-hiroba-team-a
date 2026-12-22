package jp.uchinoko.hiroba;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class HirobaApplication {

    public static void main(String[] args) {
        SpringApplication.run(HirobaApplication.class, args);
    }
}
