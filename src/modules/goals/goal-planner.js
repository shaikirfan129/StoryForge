const STORAGE_KEY='storyforge.goals.v1';
const today=()=>new Date().toLocaleDateString('en-CA');
export function loadGoals(){try{const value=JSON.parse(localStorage.getItem(STORAGE_KEY));if(value&&Array.isArray(value.goals)&&Array.isArray(value.dailyHistory))return {...value,dailySettings:{mode:'manual',target:500,weeklyPlan:{},...(value.dailySettings||{})}}}catch(error){console.warn('Goal data unavailable',error)}return {goals:[],dailyHistory:[],dailySettings:{mode:'manual',target:500,weeklyPlan:{}}}}
export function saveGoals(data){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(data));return true}catch(error){console.warn('Goal data could not be saved',error);return false}}
export function getTodayChallenge(data){
 const key=today();let record=data.dailyHistory.find(item=>item.date===key);
 if(!record){data.dailyHistory.forEach(item=>{if(item.status==='active'&&item.date<key)item.status='missed'});let target=Number(data.dailySettings.target)||500;if(data.dailySettings.mode==='random')target=100+Math.floor(Math.random()*1901);if(data.dailySettings.mode==='weekly'){const day=new Date().getDay();target=Number(data.dailySettings.weeklyPlan?.[day])||target;}record={date:key,target,words:0,status:'active'};data.dailyHistory.push(record);saveGoals(data);}
 return record;
}
export function recordWriting(data,wordDelta){
 const entry=getTodayChallenge(data);
 if(Number(wordDelta)>0){entry.words+=Math.max(0,Math.floor(Number(wordDelta)));entry.status=entry.words>=entry.target?'completed':'active';saveGoals(data);}
 return entry;
}
export function goalProgress(goal,words){
 const target=Math.max(1,Number(goal.targetWords)||1),done=Math.max(0,Number(words)||0);
 return {done,target,percent:Math.min(100,Math.round(done/target*100)),remaining:Math.max(0,target-done)};
}
export function saveDailySettings(data,settings){data.dailySettings={...data.dailySettings,...settings};saveGoals(data);return getTodayChallenge(data)}
