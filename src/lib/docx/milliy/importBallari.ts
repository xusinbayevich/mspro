import type {Question} from '../../../types';
import {yozmaMezon} from '../../../../api/_lib/yozmaMezon';
import {rasmiyFan,rasmiySavolBalliniQoy} from '../../milliySertifikat';

/** Import oldindan ko'rigi va yaratuvchiga o'tkazish uchun bitta mezon. */
export function milliyImportBallari(questions: Question[], quiz: {quizType?: string;subject?: string}): Question[] {
  if(quiz.quizType!=='milliy_sertifikat')return questions;
  const fan=rasmiyFan(quiz.subject),yozma=yozmaMezon(quiz);
  return questions.map((q,i)=>{
    const n=q.yozmaRaqam??q.matchingSubNumber??q.manbaRaqami??i+1;
    if(fan)return rasmiySavolBalliniQoy(q,n,fan);
    if(!yozma)return q;
    const ish=yozma.topshiriqlar.find(t=>t.raqam===n);
    if(ish)return {...q,points:ish.ball};
    // 1–40 Rasch uchun to'g'ri/xato kuzatuvi; bu yakuniy sertifikat bali emas.
    return n>=1&&n<=40?{...q,points:1}:q;
  });
}
