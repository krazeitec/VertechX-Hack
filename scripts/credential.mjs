import {createHmac} from 'node:crypto'
const id=Number(process.argv[2]);if(!Number.isInteger(id)||id<1||id>500)throw Error('Provide centre number 1–500');console.log(createHmac('sha256',process.env.CENTRE_SECRET).update(String(id)).digest('hex'))
