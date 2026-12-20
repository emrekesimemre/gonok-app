import type { Category } from './categories';
export type Settings = { clubName:string; defaultEnvironment:'indoor'|'outdoor'; maxScore:number; duplicateScorePolicy:'overwrite'|'keep_highest'; categories:Category[] };
export type Student = { _id:string; fullName:string; birthYear:number; gender:'M'|'F'; bowType:'recurve'|'compound'; manualCategoryKey:string|null; active:boolean };
