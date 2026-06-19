import simpleGit from 'simple-git';
import path from 'path';
import fs from 'fs';
import {fileURLToPath} from 'url';
import {io} from '../index.js'
import tar from 'tar-fs';
import isGitHubUrl from 'is-github-url'
import { encrypt_env } from '../helpers/encryp-decrpy.js';
import { Project } from '../models/project.js';
import { User } from '../models/user.js';
import { sanitizeFilter } from 'mongoose';
import { detectTechStack,generateFallbackDockerfile } from '../utils/detector.js';
// import { addDeploymentToQueue } from '../Services/queueService.js';

const git=simpleGit();


export async function cloneRepo(req,res,next){
        // console.log(result)
        // console.log('here is the result passed from usermiddleware', req.result)
        const userId=req.result._id;
        console.log('check for user info when resolving for undefined id ',userId);
        // console.log('user id check brother ',userId)

        // recently: 11 june
        // const { name,repoUrl, absolutePath,envVariables } = req.body;
        const { name,repoUrl,subdomain,envVariables } = req.body;
        console.log('ye rhi request body ', req.body)
        // const {absolutePath}=req.body.absolutePath;

        console.log('check for the subdomain from gitRepo ',subdomain);

        const passedAbsolutePath=req.absolutePath;
        console.log('Absolute path from gitRepo controller ', passedAbsolutePath);

    try{

        if(!name||!repoUrl){
            throw new Error(`Field for project are missing, kindly recheck`)
        }

        // /Users/aryan_luv/Desktop/MY WORKSPACE/myProjects/ShipFlow/BackEnd/temp
        if(!fs.existsSync(passedAbsolutePath)){
            
            // console.log('repo url check...',repoUrl)

            if(!isGitHubUrl(repoUrl,{repository:true})){
                throw new Error(`The provided repo URL is invalid, kindly checkit`)
            }

            const encryptEnvVars=envVariables.map(single_env=>{

                const {key,value}=single_env;

                if(!key||!value){
                    throw new Error(`Missing fields in the env object`)
                }
                return{
                    key:single_env.key,
                    value:encrypt_env(single_env.value.toString())
                }
            }).filter(item=>item!==null);


            // console.log(`here are the encrypted envss ${encryptEnvVars}`) // gives object object so dont use ${} for logging

            //   console.log(`here are the encrypted envss `,encryptEnvVars)
            
            // req.body.envVariables=encryptEnvVars;
            // req.body.owner=userId
            // req.body.subdomain=subdomain.toLowerCase();
            // req.body.status="Queued",
            // console.log('this is whats getting saved ',req.body);


            // below create(req.body) was working fine before subdomain work
            // const project=await Project.create(req.body);

            const projectPayload = {
                name:req.body.name||"Untitled Project",
                repoUrl,
                envVariables:encryptEnvVars,
                owner:userId,
                subdomain:subdomain.toLowerCase(),
                status:"Queue"
            };
            console.log('this is whats getting saved ',projectPayload);
            const project=await Project.create(projectPayload);

            // Bull mq integration here:
            // const projId=project._id;
            // const job=await addDeploymentToQueue(projId, { passedAbsolutePath, dockerfilePath, folderName })




            console.log('project ke bare me jo bhi jana chate ho wo ye hai ',project)

            console.log('Current project status is ',project.status)
            // const projectId=project._id;
            // console.log('here is the projectId ',projectId);

            // later on improve this as hum saari info nhi send krenge for security concerns
            req.projectInfo=project; // pass krdia isko
            await git.clone(repoUrl,passedAbsolutePath);
            console.log('clone successfull') // we will emit this using socket.io later on
            
            // yhn pr detectTechstack fn ko call krenge: args: repo=passedAbsolutePath
            const techStack=detectTechStack(passedAbsolutePath);
            console.log(`Detected techstack in the gitrepocontroller is ${techStack.type}`)

            if(techStack.type==='UNKNOWN'){
                return res.status(400).json({
                    error:"Unsupported TechStack detected, we are sorry..",
                })
            }

            // if the cloned repo does not have a dockerfile or build configs
            if(techStack.type!=='CUSTOM'){
                console.log(`Using the default dockerfile by our system for ${techStack.type} stack`)
                generateFallbackDockerfile(techStack.type,passedAbsolutePath);
            }

            console.log('does it even came uptil here')
        }
        next()
    }catch(error){
        console.log(`Error cloning the repo, the link might be broken or the repo is private ${error}`)
        return;
    }
}