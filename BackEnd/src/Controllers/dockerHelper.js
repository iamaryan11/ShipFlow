import { runDockerode } from "./dockerodeController.js";
import { cloneRepo} from "./gitRepoController.js";

export async function dockerAid(req,res){
try {
        // Pass the required data from the request object to the docker function
        const projectInfo=req.projectInfo;
        const portNumber=projectInfo.port;
        console.log('this is the projectinfo for now ', projectInfo)
        console.log(`This is the port number ${portNumber}`)
        // console.log('here is the check for projectid from docker controller ',projectInfo._id)
        // const abspath=req.absolutePath; ---> undefined hai ye fix krlunga
        // console.log('ye bhi dekhlo phle ', abspath)
        console.log('here is the project info from docker helper', projectInfo)
        // security issue hai aryan yhnn pr 
        await runDockerode(req.absolutePath, req.dockerfilePath, req.folderName,req.projectInfo);

        // check res ke aage return to nhi lgana??
        res.status(200).json({
            projectId:projectInfo._id,
            // message:`Build Started succesfully`
            
            // badd mein deployment succesfull projectname ke sath dikhana, check krna projectInfo mein hi hoga ye.
            message:"Deployment sucessfull",
            url:`http://localhost:${portNumber}`
        })
    } catch (err) {
        // res.status(500).send(err.message);
        return res.status(500).json({
            error:"Deployment failed, can't do anything better call aryan"
        })
    }
}