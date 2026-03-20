"use client";

import { useState, useEffect } from "react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";

type Food = {
  id: number;
  name: string;
  calories: number;
  protein: number;
  fat: number;
  carbohydrate: number;
};

type HistoryRecord = {
  meal_time: string;
  meal_type: string;
  total_calories: number;
  total_protein: number;
  total_fat: number;
  total_carbohydrate: number;
  food_list: string;
};

const mealTypeLabel: Record<string, string> = {
  breakfast: "朝食",
  lunch: "昼食",
  dinner: "夕食",
  snack: "間食",
};

export default function Home() {
  // --- 既存の状態（State） ---
  const [keyword, setKeyword] = useState("");
  const [results, setResults] = useState<Food[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [gramsInput, setGramsInput] = useState<{ [key: number]: number }>({});
  const [nutrition, setNutrition] = useState({ calorie: 0, protein: 0, fat: 0, carbohydrate: 0 });
  const [goals, setGoals] = useState({ target_calorie: 2000, target_protein: 60, target_fat: 50, target_carbohydrate: 250 });
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [editCalorie, setEditCalorie] = useState(2000);
  const [editPfcRatio, setEditPfcRatio] = useState({ p: 15, f: 25, c: 60 });

  // --- 追加: 食事記録のタイミング ---
  const [mealType, setMealType] = useState("breakfast");
  const [mealTime, setMealTime] = useState("");

  // --- 追加: AI解析用の状態 ---
  const [extKeyword, setExtKeyword] = useState("");
  const [isExtLoading, setIsExtLoading] = useState(false);
  const [selectedExtItem, setSelectedExtItem] = useState<any | null>(null);
  const [manualPfc, setManualPfc] = useState({ calories: 0, protein: 0, fat: 0, carbohydrate: 0, grams: 100 });

  // --- 追加: 履歴用の状態 ---
  const [history, setHistory] = useState<HistoryRecord[]>([]);

  // --- データ取得関数 (既存) ---
  const fetchTodayNutrition = async () => {
    try {
      const response = await fetch("http://127.0.0.1:8000/api/records/today");
      if (response.ok) setNutrition(await response.json());
    } catch (error) { console.error("栄養データの取得失敗", error); }
  };

  const fetchGoals = async () => {
    try {
      const response = await fetch("http://127.0.0.1:8000/api/goals");
      if (response.ok) {
        const data = await response.json();
        setGoals(data);
        setEditCalorie(data.target_calorie);
        if (data.target_calorie > 0) {
          setEditPfcRatio({
            p: Math.round((data.target_protein * 4 / data.target_calorie) * 100),
            f: Math.round((data.target_fat * 9 / data.target_calorie) * 100),
            c: Math.round((data.target_carbohydrate * 4 / data.target_calorie) * 100)
          });
        }
      }
    } catch (error) { console.error("目標値の取得失敗", error); }
  };

  // --- 追加: 履歴取得関数 ---
  const fetchHistory = async () => {
    try {
      const response = await fetch("http://127.0.0.1:8000/api/records/history");
      if (response.ok) {
        const data = await response.json();
        setHistory(data.history);
      }
    } catch (error) { console.error("履歴の取得失敗", error); }
  };

  useEffect(() => {
    fetchTodayNutrition();
    fetchGoals();
    fetchHistory();

    // 初期値として現在時刻をセット
    const now = new Date();
    setMealTime(`${String(now.getHours()).padStart(2, '0')}:00`);
  }, []);

  // --- 操作系関数 (既存 + 追加) ---
  const handleSearch = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`http://127.0.0.1:8000/api/foods/search?keyword=${keyword}`);
      const data = await response.json();
      setResults(data.results);
    } finally { setIsLoading(false); }
  };

  const handleGeminiSearch = async () => {
    if (!extKeyword) return;
    setIsExtLoading(true);
    setSelectedExtItem(null); // 前回の結果をクリア
    try {
      const response = await fetch("http://127.0.0.1:8000/api/external/gemini-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product_name: extKeyword }),
      });
      
      if (!response.ok) throw new Error("解析に失敗しました");
      
      const data = await response.json();
      
      // Geminiから返ってきたデータをフォームの状態にセット
      setManualPfc({
        calories: data.calories,
        protein: data.protein,
        fat: data.fat,
        carbohydrate: data.carbohydrate,
        grams: 100, // デフォルト値
      });
      
      // 解析結果を表示するために選択状態にする
      setSelectedExtItem({ name: data.name });
    } catch (error) {
      alert("AI解析エラーが発生しました");
    } finally {
      setIsExtLoading(false);
    }
  };

  const handleRecord = async (foodId: number, grams?: number) => {
    const finalGrams = grams || gramsInput[foodId] || 100;
    try {
      const response = await fetch("http://127.0.0.1:8000/api/records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          food_id: foodId, 
          grams: finalGrams,
          meal_type: mealType,
          meal_time: mealTime
        }),
      });
      if (response.ok) {
        alert("記録しました！");
        fetchTodayNutrition();
        fetchHistory();
      }
    } catch (error) { console.error(error); }
  };

  // ▼ 追加: 外部商品をDBに保存してから記録する
  const handleSaveAndRecordExternal = async () => {
    try {
      // 1. 新しい食品としてDBに保存
      const resFood = await fetch("http://127.0.0.1:8000/api/foods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: selectedExtItem.name,
          calorie: manualPfc.calories,
          protein: manualPfc.protein,
          fat: manualPfc.fat,
          carbohydrate: manualPfc.carbohydrate
        }),
      });
      const newFood = await resFood.json();

      // 2. そのまま食事として記録
      await handleRecord(newFood.id, manualPfc.grams);
      
      // 状態リセット
      setSelectedExtItem(null);
      setExtKeyword("");
    } catch (error) { alert("保存に失敗しました"); }
  };

  const handleSaveGoals = async () => {
    const calculatedGoals = {
      target_calorie: editCalorie,
      target_protein: Math.round((editCalorie * (editPfcRatio.p / 100)) / 4),
      target_fat: Math.round((editCalorie * (editPfcRatio.f / 100)) / 9),
      target_carbohydrate: Math.round((editCalorie * (editPfcRatio.c / 100)) / 4),
    };
    const response = await fetch("http://127.0.0.1:8000/api/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(calculatedGoals),
    });
    if (response.ok) {
      setGoals(calculatedGoals);
      setIsEditingGoal(false);
    }
  };

  const calcProgress = (current: number, target: number) => {
    if (target === 0) return 0;
    return Math.min(Math.round((current / target) * 100), 100);
  };

  const pfcData = [
    { name: "タンパク質", value: nutrition.protein },
    { name: "脂質", value: nutrition.fat },
    { name: "炭水化物", value: nutrition.carbohydrate },
  ];
  const COLORS = ["#3B82F6", "#10B981", "#F59E0B"];

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6 space-y-6 text-gray-800">
      <div className="max-w-4xl mx-auto space-y-6">
        
        {/* --- セクション1: ダッシュボード (既存) --- */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-2xl font-black tracking-tight text-gray-900">MY NUTRITION</h1>
            <button onClick={() => setIsEditingGoal(!isEditingGoal)} className="text-sm font-medium text-blue-600 hover:text-blue-700 bg-blue-50 py-2 px-4 rounded-full transition-colors">
              {isEditingGoal ? "閉じる" : "目標設定"}
            </button>
          </div>

          {/* 目標設定フォーム (既存) */}
          {isEditingGoal && (
            <div className="bg-gray-50 p-6 rounded-xl mb-6 border border-gray-200 animate-in fade-in slide-in-from-top-4 duration-300">
              <h3 className="font-bold mb-4">1日の目標バランス</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1">目標カロリー (kcal)</label>
                  <input type="number" className="w-full sm:w-1/3 border-2 border-gray-200 rounded-lg p-2 focus:border-blue-500 outline-none transition-all" value={editCalorie} onChange={e => setEditCalorie(Number(e.target.value))} />
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">P (%)</label>
                    <input type="number" className="w-full border-2 border-gray-200 rounded-lg p-2" value={editPfcRatio.p} onChange={e => setEditPfcRatio({...editPfcRatio, p: Number(e.target.value)})} />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">F (%)</label>
                    <input type="number" className="w-full border-2 border-gray-200 rounded-lg p-2" value={editPfcRatio.f} onChange={e => setEditPfcRatio({...editPfcRatio, f: Number(e.target.value)})} />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">C (%)</label>
                    <input type="number" className="w-full border-2 border-gray-200 rounded-lg p-2" value={editPfcRatio.c} onChange={e => setEditPfcRatio({...editPfcRatio, c: Number(e.target.value)})} />
                  </div>
                </div>
                <div className="flex items-center justify-between">
                   <span className={`text-sm font-bold ${editPfcRatio.p + editPfcRatio.f + editPfcRatio.c !== 100 ? 'text-red-500' : 'text-green-600'}`}>
                    合計: {editPfcRatio.p + editPfcRatio.f + editPfcRatio.c}%
                  </span>
                  <button onClick={handleSaveGoals} disabled={editPfcRatio.p + editPfcRatio.f + editPfcRatio.c !== 100} className="bg-blue-600 text-white px-8 py-2 rounded-lg font-bold disabled:bg-gray-300 shadow-lg shadow-blue-200">保存</button>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
            <div className="space-y-6">
              <div>
                <p className="text-gray-400 text-xs font-bold uppercase tracking-wider">Calories</p>
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-black">{nutrition.calorie}</span>
                  <span className="text-gray-400 font-medium">/ {goals.target_calorie} kcal</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-3 mt-3 overflow-hidden">
                  <div className="bg-gradient-to-r from-red-500 to-orange-400 h-full transition-all duration-1000 ease-out" style={{ width: `${calcProgress(nutrition.calorie, goals.target_calorie)}%` }}></div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {/* P */}
                <div>
                  <div className="flex justify-between text-xs font-bold mb-1"><span className="text-blue-500 uppercase">Protein</span><span className="text-gray-500">{nutrition.protein}g / {goals.target_protein}g</span></div>
                  <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden"><div className="bg-blue-500 h-full transition-all duration-1000" style={{ width: `${calcProgress(nutrition.protein, goals.target_protein)}%` }}></div></div>
                </div>
                {/* F */}
                <div>
                  <div className="flex justify-between text-xs font-bold mb-1"><span className="text-emerald-500 uppercase">Fat</span><span className="text-gray-500">{nutrition.fat}g / {goals.target_fat}g</span></div>
                  <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden"><div className="bg-emerald-500 h-full transition-all duration-1000" style={{ width: `${calcProgress(nutrition.fat, goals.target_fat)}%` }}></div></div>
                </div>
                {/* C */}
                <div>
                  <div className="flex justify-between text-xs font-bold mb-1"><span className="text-amber-500 uppercase">Carbs</span><span className="text-gray-500">{nutrition.carbohydrate}g / {goals.target_carbohydrate}g</span></div>
                  <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden"><div className="bg-amber-500 h-full transition-all duration-1000" style={{ width: `${calcProgress(nutrition.carbohydrate, goals.target_carbohydrate)}%` }}></div></div>
                </div>
              </div>
            </div>

            <div className="h-64 flex flex-col items-center justify-center bg-gray-50 rounded-2xl border border-dashed border-gray-200">
               {(nutrition.protein > 0 || nutrition.fat > 0 || nutrition.carbohydrate > 0) ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pfcData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={70} outerRadius={90} paddingAngle={5}>
                      {pfcData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} stroke="none" />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-gray-400 text-sm font-medium">No data recorded yet</p>
              )}
            </div>
          </div>
        </div>

        {/* --- セクション2: AI市販品解析 (Gemini版) --- */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
            <span className="bg-purple-100 text-purple-600 p-1.5 rounded-lg text-sm">AI</span>
            市販品・外食をAIで解析して追加
          </h2>
          <div className="flex gap-2 mb-6">
            <input 
              type="text" 
              placeholder="商品名やメニューを入力 (例: コンビニの鮭おにぎり)" 
              className="flex-1 border-2 border-gray-100 rounded-xl px-4 py-3 focus:border-purple-400 outline-none transition-all" 
              value={extKeyword} 
              onChange={(e) => setExtKeyword(e.target.value)} 
              onKeyDown={(e) => e.key === "Enter" && handleGeminiSearch()}
            />
            <button 
              onClick={handleGeminiSearch} 
              disabled={isExtLoading}
              className="bg-purple-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-purple-700 disabled:bg-gray-300 transition-colors shadow-lg shadow-purple-100"
            >
              {isExtLoading ? "解析中..." : "AI解析"}
            </button>
          </div>

          {/* AI解析結果の確認・修正フォーム */}
          {selectedExtItem && (
            <div className="bg-purple-50 p-6 rounded-2xl border-2 border-purple-100 animate-in zoom-in-95 duration-200">
              <h3 className="font-bold text-purple-900 mb-4 flex items-center gap-2">
                ✨ AIによる「{selectedExtItem.name}」の推定栄養素
              </h3>
              <p className="text-xs text-purple-400 mb-4 font-bold">※数値は目安です。必要に応じて修正してください。</p>
              
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
                <div>
                  <label className="block text-xs font-bold text-purple-400 uppercase mb-1">Calories (kcal)</label>
                  <input type="number" className="w-full border-2 border-white rounded-lg p-2" value={manualPfc.calories} onChange={e => setManualPfc({...manualPfc, calories: Number(e.target.value)})} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-purple-400 uppercase mb-1">Protein (g)</label>
                  <input type="number" className="w-full border-2 border-white rounded-lg p-2" value={manualPfc.protein} onChange={e => setManualPfc({...manualPfc, protein: Number(e.target.value)})} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-purple-400 uppercase mb-1">Fat (g)</label>
                  <input type="number" className="w-full border-2 border-white rounded-lg p-2" value={manualPfc.fat} onChange={e => setManualPfc({...manualPfc, fat: Number(e.target.value)})} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-purple-400 uppercase mb-1">Carbs (g)</label>
                  <input type="number" className="w-full border-2 border-white rounded-lg p-2" value={manualPfc.carbohydrate} onChange={e => setManualPfc({...manualPfc, carbohydrate: Number(e.target.value)})} />
                </div>
              </div>
              
              <div className="flex flex-col sm:flex-row items-center gap-4 border-t border-purple-100 pt-6">
                <div className="grid grid-cols-3 gap-2 w-full sm:flex-1">
                  <div>
                    <label className="block text-[10px] font-bold text-purple-400 uppercase mb-1">種類</label>
                    <select value={mealType} onChange={(e) => setMealType(e.target.value)} className="w-full border-2 border-white rounded-lg p-2 text-sm focus:border-purple-400 outline-none bg-white">
                      <option value="breakfast">朝食</option>
                      <option value="lunch">昼食</option>
                      <option value="dinner">夕食</option>
                      <option value="snack">間食</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-purple-400 uppercase mb-1">時間</label>
                    <select value={mealTime.split(':')[0] || "12"} onChange={(e) => setMealTime(`${e.target.value.padStart(2, '0')}:00`)} className="w-full border-2 border-white rounded-lg p-2 text-sm focus:border-purple-400 outline-none bg-white">
                      {[...Array(24)].map((_, i) => (
                        <option key={i} value={String(i).padStart(2, '0')}>{String(i).padStart(2, '0')}:00</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-purple-400 uppercase mb-1">量 (g/個)</label>
                    <input type="number" className="w-full border-2 border-white rounded-lg p-2 text-sm focus:border-purple-400 outline-none" value={manualPfc.grams} onChange={e => setManualPfc({...manualPfc, grams: Number(e.target.value)})} />
                  </div>
                </div>
                <button 
                  onClick={handleSaveAndRecordExternal}
                  className="bg-purple-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-purple-700 shadow-lg shadow-purple-200 w-full sm:w-auto sm:mt-5 whitespace-nowrap"
                >
                  保存して記録
                </button>
              </div>
            </div>
          )}
        </div>

        {/* --- セクション3: 既存の食品検索 (既存) --- */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <h2 className="text-xl font-bold mb-6">登録済み食品から選ぶ</h2>
          <div className="flex gap-2 mb-6">
            <input type="text" placeholder="卵、鶏胸肉..." className="flex-1 border-2 border-gray-100 rounded-xl px-4 py-3 focus:border-blue-400 outline-none transition-all" value={keyword} onChange={(e) => setKeyword(e.target.value)} />
            <button onClick={handleSearch} disabled={isLoading} className="bg-gray-900 text-white px-6 py-3 rounded-xl font-bold hover:bg-black disabled:bg-gray-300 transition-colors">
              {isLoading ? "..." : "検索"}
            </button>
          </div>
          <div className="space-y-3">
            {results.map((food) => (
              <div key={food.id} className="border border-gray-100 rounded-2xl p-4 flex flex-col xl:flex-row justify-between items-center gap-4 hover:shadow-md transition-shadow">
                <div className="flex-1 w-full text-center xl:text-left">
                  <h3 className="font-bold text-gray-900">{food.name}</h3>
                  <p className="text-xs font-medium text-gray-400 mt-1">
                    {food.calories}kcal <span className="mx-1">/</span> P:{food.protein}g F:{food.fat}g C:{food.carbohydrate}g
                  </p>
                </div>
                <div className="flex flex-wrap justify-center xl:justify-end items-center gap-2 w-full xl:w-auto">
                  <select value={mealType} onChange={e => setMealType(e.target.value)} className="w-24 text-sm border-2 border-gray-100 rounded-lg p-2 focus:border-blue-400 outline-none bg-white cursor-pointer">
                    <option value="breakfast">朝食</option>
                    <option value="lunch">昼食</option>
                    <option value="dinner">夕食</option>
                    <option value="snack">間食</option>
                  </select>
                  <select value={mealTime.split(':')[0] || "12"} onChange={(e) => setMealTime(`${e.target.value.padStart(2, '0')}:00`)} className="w-20 text-sm border-2 border-gray-100 rounded-lg p-2 focus:border-blue-400 outline-none bg-white cursor-pointer">
                    {[...Array(24)].map((_, i) => (
                      <option key={i} value={String(i).padStart(2, '0')}>{String(i).padStart(2, '0')}:00</option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1">
                    <input type="number" min="1" defaultValue="100" onChange={(e) => setGramsInput({ ...gramsInput, [food.id]: Number(e.target.value) })} className="w-20 border-2 border-gray-100 rounded-lg px-2 py-2 text-right font-bold focus:border-blue-500 outline-none" />
                    <span className="text-gray-400 font-bold text-sm mr-1">g</span>
                  </div>
                  <button onClick={() => handleRecord(food.id)} className="bg-green-500 hover:bg-green-600 text-white px-5 py-2 rounded-lg font-bold shadow-lg shadow-green-100 transition-all active:scale-95 whitespace-nowrap">記録</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* --- セクション4: 食事履歴 --- */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <h2 className="text-xl font-bold mb-6">食事履歴 (最近の記録)</h2>
          {history.length === 0 ? (
            <p className="text-gray-400 text-sm font-medium">履歴がありません</p>
          ) : (
            <div className="space-y-4">
              {history.map((record, index) => (
                <div key={index} className="border-l-4 border-blue-500 pl-4 py-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-gray-50 rounded-r-xl pr-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-black text-gray-700">{record.meal_time?.slice(0, 5) || "不明"}</span>
                      <span className="text-xs bg-gray-200 text-gray-600 px-2 py-0.5 rounded-full font-bold">
                        {mealTypeLabel[record.meal_type] || record.meal_type}
                      </span>
                    </div>
                    <p className="font-bold text-gray-900 text-sm">{record.food_list}</p>
                  </div>
                  <div className="text-left sm:text-right flex-shrink-0">
                    <p className="text-lg font-black text-gray-800">{Math.round(record.total_calories)} <span className="text-xs text-gray-500 font-medium">kcal</span></p>
                    <p className="text-xs font-bold text-gray-400 mt-1">
                      P: <span className="text-blue-500">{Math.round(record.total_protein)}g</span> 
                      <span className="mx-1">/</span>
                      F: <span className="text-emerald-500">{Math.round(record.total_fat)}g</span> 
                      <span className="mx-1">/</span>
                      C: <span className="text-amber-500">{Math.round(record.total_carbohydrate)}g</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}