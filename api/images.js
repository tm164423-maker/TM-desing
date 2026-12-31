const https=require("https");
const { neon } = require("@neondatabase/serverless");
const REPO="tm164423-maker/TM-desing",BRANCH="main",FOLDER="imagens",MAX_BYTES=3*1024*1024;
function github(path,method,body){
 return new Promise((resolve,reject)=>{
  const data=body?Buffer.from(JSON.stringify(body)):null;
  const req=https.request({hostname:"api.github.com",path,method,headers:{
   "Accept":"application/vnd.github+json","Authorization":"Bearer "+process.env.GITHUB_TOKEN,
   "X-GitHub-Api-Version":"2022-11-28","User-Agent":"TM-DESIGN-image-gallery",
   ...(data?{"Content-Type":"application/json","Content-Length":data.length}:{})
  }},res=>{
   let raw="";res.setEncoding("utf8");res.on("data",c=>raw+=c);res.on("end",()=>{
    let json={};try{json=raw?JSON.parse(raw):{}}catch(_){}
    if(res.statusCode<200||res.statusCode>=300){const e=new Error(json.message||"GitHub respondeu com erro.");e.status=res.statusCode;return reject(e)}
    resolve(json);
   });
  });req.on("error",reject);if(data)req.write(data);req.end();
 });
}
function readBody(req){
 return new Promise((resolve,reject)=>{
  const chunks=[];let size=0;
  req.on("data",chunk=>{size+=chunk.length;if(size>5*1024*1024){reject(new Error("Requisição muito grande."));req.destroy();return}chunks.push(chunk)});
  req.on("end",()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")||"{}"))}catch(_){reject(new Error("Dados enviados inválidos."))}});
  req.on("error",reject);
 });
}
function slug(v){return String(v||"arte-tm-design").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,55)||"arte-tm-design"}
async function getCatalog(){
 try{const f=await github("/repos/"+REPO+"/contents/"+FOLDER+"/catalogo.json?ref="+BRANCH,"GET");return{sha:f.sha,items:JSON.parse(Buffer.from(f.content,"base64").toString("utf8"))}}
 catch(e){if(e.status===404)return{sha:null,items:[]};throw e}
}
async function saveCatalog(c){
 const body={message:"Atualizar catálogo de imagens TM DESIGN",branch:BRANCH,content:Buffer.from(JSON.stringify(c.items,null,2)).toString("base64")};
 if(c.sha)body.sha=c.sha;return github("/repos/"+REPO+"/contents/"+FOLDER+"/catalogo.json","PUT",body);
}
module.exports=async(req,res)=>{
 res.setHeader("Access-Control-Allow-Origin","*");res.setHeader("Access-Control-Allow-Methods","GET,POST,DELETE,OPTIONS");res.setHeader("Access-Control-Allow-Headers","Content-Type,x-tm-admin-key");
 if(req.method==="OPTIONS")return res.status(204).end();
 if(!process.env.GITHUB_TOKEN)return res.status(500).json({error:"Falta configurar GITHUB_TOKEN nas variáveis de ambiente da Vercel."});
 try{
  if(req.method==="GET"){
   const c=await getCatalog();
   if(process.env.DATABASE_URL){
    const sql=neon(process.env.DATABASE_URL);
    for(const item of c.items){
     const imageUrl="https://raw.githubusercontent.com/"+REPO+"/"+BRANCH+"/"+FOLDER+"/"+encodeURIComponent(item.name);
     await sql`INSERT INTO public.artes (nome, descricao, preco, imagem, ativo)
       SELECT ${item.title||item.name}, ${item.description||""}, ${Number(item.price)||0}, ${imageUrl}, TRUE
       WHERE NOT EXISTS (SELECT 1 FROM public.artes WHERE imagem = ${imageUrl})`;
    }
   }
   return res.status(200).json({images:c.items.map(x=>({...x,url:"https://raw.githubusercontent.com/"+REPO+"/"+BRANCH+"/"+FOLDER+"/"+encodeURIComponent(x.name)}))});
  }
  const secret=process.env.TM_UPLOAD_SECRET;
  if(!secret)return res.status(500).json({error:"Falta configurar TM_UPLOAD_SECRET na Vercel."});
  if(String(req.headers["x-tm-admin-key"]||"")!==secret)return res.status(401).json({error:"Chave de administrador incorreta."});
  const body=await readBody(req);
  if(req.method==="POST"){
   const types={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"},ext=types[body.contentType];
   if(!ext||typeof body.base64!=="string")return res.status(400).json({error:"Formato inválido. Use PNG, JPG ou WEBP."});
   const bytes=Buffer.from(body.base64,"base64");if(!bytes.length||bytes.length>MAX_BYTES)return res.status(400).json({error:"A imagem deve ter até 3 MB."});
   const title=String(body.title||"Arte TM DESIGN").trim().slice(0,80),description=String(body.description||"").trim().slice(0,220),price=Math.max(0,Number(body.price)||0);
   const name=Date.now()+"-"+slug(title)+"."+ext,path=FOLDER+"/"+name;
   await github("/repos/"+REPO+"/contents/"+path,"PUT",{message:"Adicionar imagem à galeria TM DESIGN",branch:BRANCH,content:bytes.toString("base64")});
   const c=await getCatalog();c.items.unshift({name,title,description,price});await saveCatalog(c);
   if(process.env.DATABASE_URL){
    const sql=neon(process.env.DATABASE_URL);
    const imageUrl="https://raw.githubusercontent.com/"+REPO+"/"+BRANCH+"/"+FOLDER+"/"+encodeURIComponent(name);
    await sql`INSERT INTO public.artes (nome, descricao, preco, imagem, ativo) VALUES (${title}, ${description}, ${price}, ${imageUrl}, TRUE)`;
   }
   return res.status(201).json({ok:true,name});
  }
  if(req.method==="DELETE"){
   const name=String(body.name||"");if(!/^[0-9]+-[a-z0-9-]+\.(png|jpg|webp)$/.test(name))return res.status(400).json({error:"Nome de imagem inválido."});
   const path=FOLDER+"/"+name,file=await github("/repos/"+REPO+"/contents/"+path+"?ref="+BRANCH,"GET");
   await github("/repos/"+REPO+"/contents/"+path,"DELETE",{message:"Excluir imagem da galeria TM DESIGN",branch:BRANCH,sha:file.sha});
   const c=await getCatalog();c.items=c.items.filter(x=>x.name!==name);await saveCatalog(c);
   if(process.env.DATABASE_URL){
    const sql=neon(process.env.DATABASE_URL);
    const imageUrl="https://raw.githubusercontent.com/"+REPO+"/"+BRANCH+"/"+FOLDER+"/"+encodeURIComponent(name);
    await sql`UPDATE public.artes SET ativo = FALSE WHERE imagem = ${imageUrl}`;
   }
   return res.status(200).json({ok:true});
  }
  return res.status(405).json({error:"Método não permitido."});
 }catch(e){console.error("TM DESIGN images API:",e);return res.status(500).json({error:e.message||"Erro interno ao processar imagem."})}
};
module.exports.config={api:{bodyParser:false}};
