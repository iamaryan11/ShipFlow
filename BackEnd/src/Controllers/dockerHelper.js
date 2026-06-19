// import { runDockerode } from "./dockerodeController.js";
// import { cloneRepo} from "./gitRepoController.js";

// export async function dockerAid(req,res){
// try {
//         // Pass the required data from the request object to the docker function
//         const projectInfo=req.projectInfo;
//         const portNumber=projectInfo.port;
//         console.log('this is the projectinfo for now ', projectInfo)
//         console.log(`This is the port number ${portNumber}`)
//         // console.log('here is the check for projectid from docker controller ',projectInfo._id)
//         // const abspath=req.absolutePath; ---> undefined hai ye fix krlunga
//         // console.log('ye bhi dekhlo phle ', abspath)
//         console.log('here is the project info from docker helper', projectInfo)
//         // security issue hai aryan yhnn pr 
//         await runDockerode(req.absolutePath, req.dockerfilePath, req.folderName,req.projectInfo);

//         // check res ke aage return to nhi lgana??
//         res.status(200).json({
//             projectId:projectInfo._id,
//             // message:`Build Started succesfully`
            
//             // badd mein deployment succesfull projectname ke sath dikhana, check krna projectInfo mein hi hoga ye.
//             message:"Deployment sucessfull",
//             url:`http://localhost:${portNumber}`
//         })
//     } catch (err) {
//         // res.status(500).send(err.message);
//         return res.status(500).json({
//             error:"Deployment failed, can't do anything better call aryan"
//         })
//     }
// }


// src/Controllers/dockerHelper.js
import { addDeploymentToQueue } from "../Services/queueService.js";

export async function dockerAid(req, res) {
    try {
        const projectInfo = req.projectInfo;
        // const projectData = projectInfo.toObject ? projectInfo.toObject() : projectInfo;
        // Ensure we have the absolute path and necessary variables from the middlewares
        const absolutePath = req.absolutePath;
        const dockerfilePath = req.dockerfilePath || null;
        const folderName = req.folderName;

        if (!projectInfo || !absolutePath || !folderName) {
            return res.status(400).json({ error: "Missing required pipeline generation fields." });
        }

        console.log('projectInfo from dockerHelper controller is ', projectInfo);
        console.log('Handing deployment payload over to BullMQ Service for Project:', projectInfo._id);

        // Pass everything the background worker will need to clone/build
        const job = await addDeploymentToQueue(projectInfo._id.toString(), {
            absolutePath,
            dockerfilePath,
            folderName,
            // projectInfo:projectData// Passing the Mongoose object data
            projectInfo// Passing the Mongoose object data

        });

        // Response is now 202 Accepted. The browser stops spinning immediately!
        return res.status(202).json({
            success: true,
            projectId: projectInfo._id,
            jobId: job.id,
            message: "Deployment successfully added to queue. Compilation starting in background.",
            status: "Queued"
        });

    } catch (err) {
        console.error(" Queue Handoff Failed:", err.message);
        return res.status(500).json({
            error: "Queue ingestion failed, can't do anything better call aryan"
        });
    }
}