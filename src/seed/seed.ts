import 'dotenv/config'
import { getPayload } from 'payload'
import config from '../../payload.config'
const payload = await getPayload({ config })
try {
  const email = process.env.SEED_ADMIN_EMAIL || 'admin@payload.local'
  const password = process.env.SEED_ADMIN_PASSWORD
  if (!password || password.length < 12) throw new Error('Set SEED_ADMIN_PASSWORD to at least 12 characters in .env.')
  let admin = (await payload.find({collection:'users',where:{email:{equals:email}},limit:1})).docs[0]
  if(!admin) admin = await payload.create({collection:'users',data:{email,password,name:'Alex Morgan',role:'admin'},overrideAccess:true})
  const existing = await payload.count({collection:'organizations'})
  if(existing.totalDocs) { console.info('CRM already contains organizations; seed skipped to preserve existing data.'); }
  else {
    const names = ['Acme GmbH','Alpine Innovation','Nordlicht Studio','Greenline Energy','Danube Digital','Orbit Ventures','Kern & Partner','Bluebird Health','Atelier West','FutureWorks']
    const orgs = []
    for(let i=0;i<names.length;i++)orgs.push(await payload.create({collection:'organizations',data:{name:names[i],type:i%2?'Partner':'Customer',email:`hello@company${i+1}.example`,website:`https://company${i+1}.example`,phone:`+43 1 555 ${String(i+1).padStart(4,'0')}`,address:`${10+i} Ringstraße, Vienna, Austria`,status:i===9?'prospect':'active',notes:'Fictional demonstration organization.'}}))
    const first=['Anna','Lukas','Sofia','Felix','Mia','David','Emma','Paul','Lena','Noah']
    const last=['Müller','Huber','Bauer','Wagner','Gruber','Weber','Fischer','Berger','Steiner','Wolf']
    const contacts=[]
    for(let i=0;i<30;i++)contacts.push(await payload.create({collection:'contacts',data:{firstName:first[i%10],lastName:last[Math.floor(i/10)*3+i%10 > 9 ? (Math.floor(i/10)*3+i%10)%10 : Math.floor(i/10)*3+i%10],email:`contact${i+1}@company${i%8+1}.example`,jobTitle:['Marketing Manager','Partnership Lead','Founder'][i%3],organization:orgs[i%8].id,status:i%7===0?'lead':'active',notes:'Fictional demo contact.'}}))
    const now=new Date()
    const at=(offset:number,day:number,hour=18)=>new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+offset,day,hour)).toISOString()
    const events=[]
    for(let i=0;i<10;i++){
      const offset=i<3?-1:i<7?0:1,day=3+(i%4)*6
      events.push(await payload.create({collection:'events',data:{title:['Partner Networking Evening','AI Workshop','Customer Breakfast','Sustainability Forum','Product Roundtable','Community Open House','Leadership Exchange','Design Meetup','Growth Summit','Autumn Reception'][i],description:'A fictional community event for the AI Assistant prototype.',startDate:at(offset,day),endDate:at(offset,day,20),location:['Vienna Hub','Danube Campus','Online'][i%3],capacity:20+i*5,status:Date.parse(at(offset,day))<Date.now()?'completed':'planned',organization:orgs[i].id}}))
      for(let j=0;j<8;j++){
        const past=Date.parse(at(offset,day))<Date.now()
        const status = j===0?'cancelled':past?(j===1?'no-show':'attended'):(j<3?'registered':'confirmed')
        await payload.create({collection:'registrations',data:{event:events[i].id,contact:contacts[(i*3+j)%30].id,status,registrationDate:at(offset,Math.max(1,day-2),10)}})
      }
    }
    for(let i=0;i<20;i++)await payload.create({collection:'tasks',data:{title:`Follow up with ${contacts[i].firstName} ${contacts[i].lastName}`,description:'Discuss next steps and upcoming events.',dueDate:at(i<6?-1:i<15?0:1,5+i%20,9),status:i<6?'done':i%3===0?'in-progress':'open',priority:i%4===0?'high':'medium',contact:contacts[i].id,organization:orgs[i%8].id,event:events[i%10].id,assignedTo:admin.id}})
    console.info('Seeded 10 organizations, 30 contacts, 10 events, 80 registrations and 20 tasks.')
  }
  if(!(await payload.count({collection:'products'})).totalDocs) {
    for(const product of [
      {name:'Community Toolkit',description:'Workshop materials for community organizers.',price:49,status:'active' as const},
      {name:'Event Starter Pack',description:'Reusable supplies for small events.',price:89,status:'active' as const},
      {name:'Archive Box',description:'A discontinued demonstration product.',price:24,status:'archived' as const},
    ]) await payload.create({collection:'products',data:product})
    console.info('Seeded 3 products discovered through the generic AI schema registry.')
  }
  console.info('Admin email: '+email+'. Password is SEED_ADMIN_PASSWORD in .env.')
} finally { await payload.destroy() }

// Payload's CLI loader can retain worker handles after shutdown.
process.exit(0)
