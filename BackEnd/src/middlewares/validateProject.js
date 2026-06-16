import { Project } from '../models/project.js';

const validateSubdomainInput=(subdomain)=>{
    const subdomainRegex=/^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])?$/;
    return subdomainRegex.test(subdomain); // return true if valid, else false (you know this aryan)

};

export async function validateProjectCreation(req,res,next){
    console.log('request object check from subdomain middleware ',req.body);
    const {subdomain}=req.body;

    if(!subdomain){
        return res.status(400).json({
            error:"Subdomain is a required field, kindly enter it..",
        })
    }

    if(!validateSubdomainInput(subdomain)){
        return res.status(400).json({
            error:"Invalid subdomain format, use only lowercase letters, numbers or hyphens but don't put them in starting or ending",
        });
    }

    const reservedKeywords=['api','admin','caddy','shipflow', 'dashboard','www','localhost'];

    if(reservedKeywords.includes(subdomain.toLowerCase())){
        return res.status(400).json({
            error:"The subdomain prefix is reserved for admin (developer), kindly change it",
        })
    }

    try {
        const existingProject=await Project.findOne({subdomain: subdomain.toLowerCase()});
        if(existingProject){
            return res.status(400).json({ error: "This subdomain is already taken by another user for one of their project." });
        }
        // agr sb shi hai then move to the express controller
        next();
    } catch (err) {
        return res.status(500).json({error: "Internal server error during validation from subdomain validator." });
    }

}