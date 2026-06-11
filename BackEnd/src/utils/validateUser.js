import validator from 'validator';
export async function validateUserOnboardPaylaod(data){
 const mandatory_fields=   ['userName','emailId','password'];
 const IsAllowed= mandatory_fields.every((k)=>Object.keys(data).includes(k));

 if(!IsAllowed){
    throw new Error("Some fields are missing");
 }

 if(!validator.isEmail(data.emailId)){
    throw new Error('Invalid Email addrewss');
 }

 if(!validator.isStrongPassword(data.password)){
    throw new Error('Password strength is too weak, please add a numeric, caps alphabet, special symbol and a length upto 8 characters');
 }
}