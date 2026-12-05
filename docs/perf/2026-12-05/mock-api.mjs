import http from 'node:http';
const profile={name:'Browser Student',email:'student@example.com',avatarUrl:'/img/avatars/user-1.svg',isPro:false,token:'local-browser-test-token'};
const location={latitude:48.8566,longitude:2.3522,zoom:12};
const previews=Array.from({length:20},(_,index)=>`demo-${String.fromCharCode(97+index)}`).map((id,index)=>({id,title:`Server apartment ${id}`,type:'apartment',price:100+index*20,previewImage:`/img/offers/${index%4+1}.jpg`,city:{name:index<16?'Paris':'Amsterdam',location},location:{...location,longitude:location.longitude+index*0.002},isPremium:index===0,rating:4.8}));
const comments=new Map();const counts=new Map();const favorites=new Set(['demo-a','demo-b']);
const reviewsFor=id=>{if(!comments.has(id))comments.set(id,Array.from({length:12},(_,i)=>({id:`${id}-review-${i}`,date:new Date(Date.UTC(2025,i,1)).toISOString(),user:{name:`Guest ${i+1}`,avatarUrl:'/img/avatars/avatar-max.svg',isPro:false},comment:`Existing server review ${i+1} for ${id}. A comfortable apartment and pleasant stay.`,rating:4})));return comments.get(id);};
http.createServer(async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','Content-Type,X-Token');res.setHeader('Access-Control-Allow-Methods','GET,POST,DELETE,OPTIONS');
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 const route=`${req.method} ${req.url}`;counts.set(route,(counts.get(route)??0)+1);console.log(route);
 const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(data===undefined?undefined:JSON.stringify(data));};
 const authorized=req.headers['x-token']===profile.token;
 const previewFor=id=>({...previews.find(p=>p.id===id)??previews[0],id,title:`Server apartment ${id}`,isFavorite:authorized&&favorites.has(id)});
 if(req.url==='/login'&&req.method==='GET'){send(authorized?200:401,authorized?profile:{message:'Unauthorized'});return;}
 if(req.url==='/login'&&req.method==='POST'){let body='';for await(const chunk of req)body+=chunk;const input=JSON.parse(body);send(200,{...profile,email:input.email});return;}
 if(req.url==='/logout'&&req.method==='DELETE'){send(204);return;}
 if(req.url==='/offers'){send(200,previews.map(p=>({...p,isFavorite:authorized&&favorites.has(p.id)})));return;}
 const parts=req.url.split('/').filter(Boolean);const id=decodeURIComponent(parts[1]??'');
 if(parts[0]==='favorite'){
  if(!authorized){send(401,{message:'Unauthorized'});return;}
  await new Promise(resolve=>setTimeout(resolve,1500));
  if(req.method==='GET'){send(200,previews.filter(p=>favorites.has(p.id)).map(p=>({...p,isFavorite:true})));return;}
  if(req.method==='POST'){
   if(id==='demo-c'&&counts.get(route)===1){send(503,{message:'Controlled favorite failure'});return;}
   if(parts[2]==='1')favorites.add(id);else favorites.delete(id);
   send(200,{...previewFor(id),description:'Favorite server apartment',bedrooms:2,goods:['Wifi','Kitchen'],host:{name:'Server Host',avatarUrl:'/img/avatars/avatar-angelina.svg',isPro:true},images:[1,3,4,6,8,10].map(n=>`/img/offers/${n}.jpg`),maxAdults:4});return;
  }
 }

 if(id==='missing'){send(404,{message:'Not found'});return;}
 if(parts[0]==='offers'&&parts.length===2){
  if(id==='permanent'||id==='auto'&&counts.get(route)<=2||id==='manual'&&counts.get(route)<=3){send(503,{message:'Controlled loader test failure'});return;}
  await new Promise(resolve=>setTimeout(resolve,300));const {previewImage,...preview}=previewFor(id);
  send(200,{...preview,description:'A server supplied description for a bright apartment in Paris.',bedrooms:2,goods:['Wifi','Kitchen','Heating'],host:{name:'Server Host',avatarUrl:'/img/avatars/avatar-angelina.svg',isPro:true},images:[1,3,4,6,8,10,12].map(n=>`/img/offers/${n}.jpg`),maxAdults:4});return;
 }
 if(parts[0]==='offers'&&parts[2]==='nearby'){send(200,previews.filter(p=>p.id!==id).slice(0,3).map(p=>({...p,isFavorite:authorized&&favorites.has(p.id)})));return;}
 if(parts[0]==='comments'&&req.method==='GET'){send(200,reviewsFor(id));return;}
 if(parts[0]==='comments'&&req.method==='POST'){
  if(!authorized){send(401,{message:'Unauthorized'});return;}
  let body='';for await(const chunk of req)body+=chunk;const input=JSON.parse(body);await new Promise(resolve=>setTimeout(resolve,1500));
  if(input.comment.startsWith('unauthorized')){send(401,{message:'Controlled expired session'});return;}
  if(input.comment.startsWith('fail')){send(503,{message:'Test review failure'});return;}
  const review={id:`${id}-posted-${reviewsFor(id).length}`,date:new Date().toISOString(),user:profile,comment:input.comment,rating:input.rating};reviewsFor(id).push(review);send(201,review);return;
 }
 send(404,{message:'Not found'});
}).listen(5180,'127.0.0.1',()=>console.log('Offer test API http://127.0.0.1:5180'));
