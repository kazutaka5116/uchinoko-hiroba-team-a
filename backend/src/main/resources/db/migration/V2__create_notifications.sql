-- お知らせ。毎日0時（日本時間）に、その日に知らせるものを書き込み、画面はそれを読み出す（docs/adr/0001-birthday-notification-storage.md）
CREATE TABLE notifications (
    id          BIGSERIAL PRIMARY KEY,
    -- お知らせを受け取る飼い主
    user_id     BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- お知らせの種類（今は BIRTHDAY だけ）
    type        VARCHAR(30) NOT NULL,
    -- お知らせの対象のペット
    pet_id      BIGINT      NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
    -- 知らせる日（日本時間の日付）
    notify_date DATE        NOT NULL,
    created_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    -- 同じ日に書き込みが2回走っても、お知らせが重ならないようにする
    CONSTRAINT uq_notifications UNIQUE (user_id, notify_date, type, pet_id)
);
