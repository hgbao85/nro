-- p1_constraints (GĐ1) — SQL thô theo docs/DATABASE.md mục 8.3. Prisma 6 không quản lý CHECK nên không sinh lệnh xoá chúng.
ALTER TABLE accounts   ADD CONSTRAINT accounts_username_normalized_lower_check CHECK (username_normalized = lower(username_normalized));
ALTER TABLE accounts   ADD CONSTRAINT accounts_email_lower_check        CHECK (email = lower(email));
ALTER TABLE characters ADD CONSTRAINT characters_gold_check             CHECK (gold >= 0);
ALTER TABLE characters ADD CONSTRAINT characters_gems_check             CHECK (gems >= 0);
ALTER TABLE characters ADD CONSTRAINT characters_level_check            CHECK (level BETWEEN 1 AND 100); -- 100 = cấp tối đa (D-37); level khớp exp do server bảo đảm (DATABASE.md mục 4.2)
ALTER TABLE characters ADD CONSTRAINT characters_stats_check            CHECK (hp >= 0 AND ki >= 0 AND exp >= 0 AND power >= 0 AND potential >= 0
                                                                              AND hp_points >= 0 AND ki_points >= 0 AND atk_points >= 0 AND def_points >= 0);
-- Còn sống ⇔ có name_normalized; đã xoá mềm ⇔ name_normalized NULL (D-15)
ALTER TABLE characters ADD CONSTRAINT characters_name_normalized_alive_check   CHECK ((deleted_at IS NULL) = (name_normalized IS NOT NULL));
