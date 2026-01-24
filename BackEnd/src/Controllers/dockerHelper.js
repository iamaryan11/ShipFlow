import { runDockerode } from "./dockerodeController.js";
export async function dockerAid(req,res){
try {
        // Pass the required data from the request object to the docker function
        await runDockerode(req.absolutePath, req.dockerfilePath, req.folderName);
        res.send("Build started successfully");
    } catch (err) {
        res.status(500).send(err.message);
    }
}