import sqlite3
import csv

# 1. データベースファイルへの接続（ファイルがなければ自動で作成されます）
# 公式ドキュメント: https://docs.python.org/ja/3/library/sqlite3.html
conn = sqlite3.connect("meal_tracker.db")
cursor = conn.cursor()

# 2. テーブル（データを保存する箱）の作成
# 既にテーブルが存在する場合は一度削除して作り直す設定にしています。
cursor.execute("DROP TABLE IF EXISTS foods")
cursor.execute("""
CREATE TABLE foods (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    calories REAL,
    protein REAL,
    fat REAL,
    carbohydrate REAL
)
""")

# 3. CSVファイルを読み込んでデータベースに挿入する
with open("foods.csv", "r", encoding="utf-8") as file:
    reader = csv.DictReader(file) # 1行目（ヘッダー）をキーとして読み込む
    for row in reader:
        # SQL文を使ってデータを挿入
        cursor.execute("""
        INSERT INTO foods (id, name, calories, protein, fat, carbohydrate)
        VALUES (?, ?, ?, ?, ?, ?)
        """, (row["id"], row["name"], row["calories"], row["protein"], row["fat"], row["carbohydrate"]))

# 4. 変更を保存（コミット）して接続を閉じる
conn.commit()
conn.close()

print("データベースの作成とデータの流し込みが完了しました！")