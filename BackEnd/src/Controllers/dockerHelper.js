import { runDockerode } from "./dockerodeController.js";
import { cloneRepo} from "./gitRepoController.js";

export async function dockerAid(req,res){
try {
        // Pass the required data from the request object to the docker function
        const projectInfo=req.projectInfo;
        console.log('this is the projectinfo for now ', projectInfo)
        // console.log('here is the check for projectid from docker controller ',projectInfo._id)
        // const abspath=req.absolutePath; ---> undefined hai ye fix krlunga
        // console.log('ye bhi dekhlo phle ', abspath)
        console.log('here is the project info from docker helper', projectInfo)
        // security issue hai aryan yhnn pr 
        await runDockerode(req.absolutePath, req.dockerfilePath, req.folderName,req.projectInfo);
        res.status(200).json({
            projectId:projectInfo._id,
            message:`Build Started succesfully`
        })
    } catch (err) {
        res.status(500).send(err.message);
    }
}