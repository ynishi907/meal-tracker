import sqlite3

# データベースに接続
conn = sqlite3.connect("meal_tracker.db")
cursor = conn.cursor()

# テーブルを作り直すため、既存のテーブルを一度削除します
cursor.execute("DROP TABLE IF EXISTS meal_records")

# meal_records（食事記録）テーブルを作成
# id: 記録の番号, food_id: 食べた食品のID, grams: 食べた量(g), created_at: 食べた日時
cursor.execute("""
CREATE TABLE IF NOT EXISTS meal_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    food_id INTEGER NOT NULL,
    grams REAL NOT NULL,
    meal_type TEXT,
    meal_time TEXT, -- 時刻（例: '08:00', '19:30'）を記録
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)
""")

# 目標テーブル
cursor.execute("""
CREATE TABLE IF NOT EXISTS user_goals (
    id INTEGER PRIMARY KEY CHECK (id = 1), -- ユーザー1人用の簡易設計のため、IDは1に固定
    target_calorie REAL DEFAULT 2000,
    target_protein REAL DEFAULT 60,
    target_fat REAL DEFAULT 50,
    target_carbohydrate REAL DEFAULT 250
)
""")

# 初期データ（デフォルトの目標値）を1件だけ入れておく
cursor.execute("""
INSERT OR IGNORE INTO user_goals (id, target_calorie, target_protein, target_fat, target_carbohydrate)
VALUES (1, 2000, 60, 50, 250)
""")


conn.commit()
conn.close()

print("食事記録用のテーブルを作成しました！")