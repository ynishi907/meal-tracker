from fastapi import FastAPI, Query, APIRouter
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import sqlite3
from datetime import date
from pydantic import BaseModel
import requests
import os
from dotenv import load_dotenv
import json
import google.generativeai as genai  # 追加
from fastapi import HTTPException
from typing import Optional

# .envファイルから設定を読み込む
load_dotenv()

# 中身を取得（前後の空白やダブルクォーテーションを取り除く安全対策を追加）
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)
model = genai.GenerativeModel('gemini-2.5-flash-lite')

# Gemini検索リクエスト用の型
class ProductRequest(BaseModel):
    product_name: str

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def get_db_connection():
    conn = sqlite3.connect("meal_tracker.db")
    conn.row_factory = sqlite3.Row
    return conn

# ------------------------------------------------
# ▼ 追加: フロントエンドから送られてくるデータの「型」を定義
# 公式ドキュメント(Pydantic): https://fastapi.tiangolo.com/ja/tutorial/body/
class MealRecord(BaseModel):
    food_id: int
    grams: float
    meal_type: Optional[str] = None  # 追加 (例: "朝食", "昼食", "夕食", "間食")
    meal_time: Optional[str] = None  # 時刻のみを想定 (例: "08:00", "12:30" など)
    created_at: Optional[str] = None  # 追加 (例: "2023-10-25 19:30:00" などを受け取れるようにする)
# ------------------------------------------------

@app.get("/")
def read_root():
    return {"message": "Meal Tracker API is running"}

@app.get("/api/foods/search")
def search_foods(keyword: str = Query(None)):
    conn = get_db_connection()
    cursor = conn.cursor()
    query = "SELECT * FROM foods WHERE name LIKE ?"
    search_term = f"%{keyword}%" if keyword else "%"
    cursor.execute(query, (search_term,))
    rows = cursor.fetchall()
    conn.close()
    return {"results": [dict(row) for row in rows]}

# ------------------------------------------------
# ▼ 追加: データを保存するAPI（@app.post を使います）
@app.post("/api/records")
def create_record(record: MealRecord):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # 送信された日時がある場合はそれを使用し、ない場合は自動で現在時刻を記録
    if record.created_at:
        cursor.execute("""
        INSERT INTO meal_records (food_id, grams, meal_type, meal_time, created_at)
        VALUES (?, ?, ?, ?, ?)
        """, (record.food_id, record.grams, record.meal_type, record.meal_time, record.created_at))
    else:
        cursor.execute("""
        INSERT INTO meal_records (food_id, grams, meal_type, meal_time)
        VALUES (?, ?, ?, ?)
        """, (record.food_id, record.grams, record.meal_type, record.meal_time))
    
    conn.commit()
    conn.close()
    
    return {"message": "記録を保存しました！"}
# ------------------------------------------------

@app.get("/api/records/today")
def get_today_nutrition():
    # データベースに接続（既存の接続用関数に合わせてください）
    conn = get_db_connection()
    # 列名を辞書のように名前でアクセスできるようにする設定（推奨）
    conn.row_factory = sqlite3.Row 
    cursor = conn.cursor()
    
    # 今日の食事記録と食品データを結合し、栄養素の合計を計算するSQL
    query = """
    SELECT
        SUM(f.calories * (m.grams / 100.0)) AS total_calorie,
        SUM(f.protein * (m.grams / 100.0)) AS total_protein,
        SUM(f.fat * (m.grams / 100.0)) AS total_fat,
        SUM(f.carbohydrate * (m.grams / 100.0)) AS total_carbohydrate
    FROM meal_records m
    INNER JOIN foods f ON m.food_id = f.id
    WHERE DATE(m.created_at) = DATE('now', 'localtime')
    """
    
    cursor.execute(query)
    result = cursor.fetchone()
    conn.close()
    
    # まだ今日の記録がない（結果がNone）場合は0を返す
    return {
        "calorie": round(result["total_calorie"] or 0, 1),
        "protein": round(result["total_protein"] or 0, 1),
        "fat": round(result["total_fat"] or 0, 1),
        "carbohydrate": round(result["total_carbohydrate"] or 0, 1)
    }

class UserGoal(BaseModel):
    target_calorie: float
    target_protein: float
    target_fat: float
    target_carbohydrate: float

# 目標値を取得するAPI (GET)
@app.get("/api/goals")
def get_goals():
    conn = get_db_connection()
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    
    cursor.execute("SELECT * FROM user_goals WHERE id = 1")
    goal = cursor.fetchone()
    conn.close()
    
    return dict(goal)

# 目標値を更新するAPI (POST または PUT)
@app.post("/api/goals")
def update_goals(goal: UserGoal):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    cursor.execute("""
    UPDATE user_goals 
    SET target_calorie = ?, target_protein = ?, target_fat = ?, target_carbohydrate = ?
    WHERE id = 1
    """, (goal.target_calorie, goal.target_protein, goal.target_fat, goal.target_carbohydrate))
    
    conn.commit()
    conn.close()
    
    return {"message": "目標値を更新しました"}

# Geminiを使用して市販品の栄養素を取得するAPI
@app.post("/api/external/gemini-search")
async def search_product_by_gemini(request: ProductRequest):
    # Geminiへの指示文（プロンプト）
    # JSON形式で返すよう厳格に指定します
    prompt = f"""
    商品名: {request.product_name}
    上記の食品について、100gまたは1食あたりの栄養成分（エネルギー、タンパク質、脂質、炭水化物）を推定してください。
    必ず以下のJSON形式のみで回答してください。余計な文章は一切含めないでください。
    単位はエネルギーがkcal、その他はg（数値のみ）としてください。

    {{
        "name": 商品名,
        "calories": 数値,
        "protein": 数値,
        "fat": 数値,
        "carbohydrate": 数値
    }}
    """

    try:
        # Gemini APIを呼び出し
        response = model.generate_content(prompt)
        
        # Markdownのコードブロック（```json ... ```）が含まれる場合があるため除去
        clean_text = response.text.strip().replace('```json', '').replace('```', '')
        
        # テキストを辞書形式に変換
        result = json.loads(clean_text)
        
        return result
    except Exception as e:
        # エラーが発生した場合は500エラーを返す
        raise HTTPException(status_code=500, detail=f"Gemini解析エラー: {str(e)}")

# 履歴の取得
@app.get("/api/records/history")
def get_meal_history():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # SQLの解説: 
    # 1. SUM(...) で各栄養素を計算
    # 2. GROUP_CONCAT で一緒に食べた食品名をカンマ区切りで結合
    # 3. GROUP BY m.meal_time で「同じ食事時間」を一つの行にまとめる
    query = """
    SELECT 
        m.meal_time,
        m.meal_type,
        SUM(f.calories * (m.grams / 100.0)) AS total_calories,
        SUM(f.protein * (m.grams / 100.0)) AS total_protein,
        SUM(f.fat * (m.grams / 100.0)) AS total_fat,
        SUM(f.carbohydrate * (m.grams / 100.0)) AS total_carbohydrate,
        GROUP_CONCAT(f.name, ', ') AS food_list
    FROM meal_records m
    JOIN foods f ON m.food_id = f.id
    GROUP BY m.meal_time, m.meal_type
    ORDER BY m.meal_time DESC
    LIMIT 50
    """
    
    cursor.execute(query)
    rows = cursor.fetchall()
    conn.close()
    
    # 結果を辞書のリスト形式に変換して返す
    history = [dict(row) for row in rows]
    return {"history": history}