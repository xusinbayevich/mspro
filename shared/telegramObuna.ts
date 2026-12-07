export type BotKanal = {id:string;nom:string;chatId:string;url:string};
export function kanalMalumoti(b:Record<string,unknown>) {
  if(typeof b.nom!=='string'||!b.nom.trim()||b.nom.trim().length>80||typeof b.chatId!=='string'||!/^(@[a-zA-Z][a-zA-Z0-9_]{4,31}|-100\d{6,13})$/.test(b.chatId))return null;
  if(typeof b.url!=='string')return null;
  try {
    const u=new URL(b.url);
    if(u.protocol!=='https:'||u.hostname!=='t.me'||u.port||u.username||u.password||u.search||u.hash||!/^\/(?:[a-zA-Z][a-zA-Z0-9_]{4,31}|\+[a-zA-Z0-9_-]{5,100}|joinchat\/[a-zA-Z0-9_-]{5,100})$/.test(u.pathname))return null;
    if(b.chatId.startsWith('@')&&u.pathname.toLowerCase()!=='/'+b.chatId.slice(1).toLowerCase())return null;
    return {nom:b.nom.trim(),chatId:b.chatId,url:u.href};
  }catch{return null;}
}
export function kanalAzosimi(m:unknown) {
  if(!m||typeof m!=='object')return false;
  const v=m as {status?:string;is_member?:boolean};
  return ['creator','administrator','member'].includes(v.status || '')||v.status==='restricted'&&v.is_member===true;
}
