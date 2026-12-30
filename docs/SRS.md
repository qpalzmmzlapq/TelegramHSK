<!-- docs/SRS.md -->
# Интервальные повторения (SRS)

Каждая ошибка (PRACTICE или HOMEWORK) → srs_items{kind, ref_id, due_at=now+24h, interval_days=1, streak=0}.
WARMUP в начале урока: взять 2–3 due (due_at<=now). Верно → interval*=2 (1→2→4→8→16), streak+1, due=now+interval. Неверно → interval=1, streak=0, due=now+24h.
«Работа над ошибками» (меню) = тот же тренажёр по всем due вне урока.
Элемент считается «в долговременной памяти» при interval>=16 и streak>=4 → архив (не показывать в warmup, но доступен в прогрессе).