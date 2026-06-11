// import {crypto} from 'node:crypto';
const crypto=await import('node:crypto')

const algorithm='aes-256-gcm'; // will put this in env too
const IV_length=12;
const key_length=32; // 32 bytes= 256 bits
const password='putthisinenvtoo'// put this in env

// hume scryptSync explicitly import krne ki zarurat nhi hai we can acess it using crypto.whatever_available
const encryption_key=crypto.scryptSync(password,'salt',key_length);


export function encrypt_env(plain_env){
    // console.log('here are the info about it being undefined',plain_env)
    // console.log('here are the info about it being undefined',{plain_env})

    const iv=crypto.randomBytes(IV_length);
    const cipher=crypto.createCipheriv(algorithm,encryption_key,iv);

    let encrypted=cipher.update(plain_env,'utf8','hex');
    encrypted+=cipher.final('hex');

    const tag=cipher.getAuthTag().toString('hex');



    return `${iv.toString('hex')}:${tag}:${encrypted}`; 
}


export  function decrypt_env(encrypted_env){
    // const [ivHex,tagHex,encryptedData]=encrypted_env_combined.split(':'); // destructure krlia teeno parts ko

    const [ivHex,tagHex,encryptedData]=encrypted_env.split(':');

    const decipher=crypto.createDecipheriv(algorithm,encryption_key,Buffer.from(ivHex,'hex'));

    decipher.setAuthTag(Buffer.from(tagHex,'hex'));
    let decrypted=decipher.update(encryptedData,'hex','utf8');
    decrypted+=decipher.final('utf8');
    return decrypted;
}

