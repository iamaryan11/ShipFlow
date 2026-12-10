// import axios from 'axios';
// const CADDY_ADMIN_URL='http://localhost:2019';
// export async function initializeCaddy(){
//     try{
//         // yhn pr humne initialize krdia,for srv0 and port 80 with an empty array so that we dont get null 0r 500 error
//         await axios.post(`${CADDY_ADMIN_URL}/load`,{
//             apps:{ http:{
//                     servers:{
//                         srv0:{
//                             listen:[":80"],
//                             routes:[]
//                         }
//                     }
//                 }
//             }
//         });
//         console.log("Caddy base server configuration initialized successfully.");
//     } catch(err){
//         console.error("Failed to initialize Caddy base configuration:",err.message);
//     }
// }
// export async function registerProjectRoute(subdomain,targetPort){
//     const domainName=`${subdomain.toLowerCase()}.shipflow.in`;
//     const newRoutePayload={
//         handle:[
//             {
//                 handler:"reverse_proxy",
//                 upstreams:[
//                     {dial:`127.0.0.1:${targetPort}`}
//                 ]
//             }
//         ],
//         match:[
//             {host:[domainName]}
//         ],
//         terminal: true
//     };
//     try{
//         await axios.post(`${CADDY_ADMIN_URL}/config/apps/http/servers/srv0/routes`,
//             newRoutePayload
//         );
//         // console.log(` Reverse proxy registered: http://${domainName} -> internal port ${targetPort}`);
//         console.log(` Reverse proxy done for http://${domainName} `);
//         return true;
//     } catch (error) {
//         console.error(` Failed to register Caddy proxy route for ${domainName}:`, error.message);
//         throw new Error(`Proxy routing provisioning failed: ${error.message}`);
//     }
// }


import axios from 'axios';

const CADDY_ADMIN_URL = process.env.CADDY_ADMIN_URL || 'http://localhost:2019';

export async function initializeCaddy() {
    try {
        // Check if srv0 already exists (thanks to --resume in docker-compose)
        // Only initialize if routes config is empty/null so restarts don't wipe live routes
        const existing = await axios.get(`${CADDY_ADMIN_URL}/config/apps/http/servers/srv0`).catch(() => null);
        if (existing && existing.data) {
            console.log("Caddy base server configuration already active.");
            return;
        }

        await axios.post(`${CADDY_ADMIN_URL}/load`, {
            apps: {
                http: {
                    servers: {
                        srv0: {
                            listen: [":80"],
                            routes: []
                        }
                    }
                }
            }
        });
        console.log("Caddy base server configuration initialized successfully.");
    } catch (err) {
        console.error("Failed to initialize Caddy base configuration:", err.message);
    }
}

export async function registerProjectRoute(subdomain, containerHost, internalPort) {
    const domainName = `${subdomain.toLowerCase()}.shipflow.in`;

    const newRoutePayload = {
        "@id": domainName, // Enables instant DELETE /id/<domainName> during container stop/delete
        handle: [
            {
                handler: "reverse_proxy",
                upstreams: [
                    { dial: `${containerHost}:${internalPort}` }
                ]
            }
        ],
        match: [
            { host: [domainName] }
        ],
        terminal: true
    };

    try {
        // Remove any stale route for this exact subdomain first (idempotency on redeploy)
        await axios.delete(`${CADDY_ADMIN_URL}/id/${domainName}`).catch(() => {});

        await axios.post(
            `${CADDY_ADMIN_URL}/config/apps/http/servers/srv0/routes`,
            newRoutePayload
        );

        console.log(`Reverse proxy registered: http://${domainName} -> http://${containerHost}:${internalPort}`);
        return true;
    } catch (error) {
        console.error(`Failed to register Caddy proxy route for ${domainName}:`, error.message);
        throw new Error(`Proxy routing provisioning failed: ${error.message}`);
    }
}

// Ready for your upcoming container stop/delete lifecycle APIs!
export async function removeProjectRoute(subdomain) {
    const domainName = `${subdomain.toLowerCase()}.shipflow.in`;
    try {
        await axios.delete(`${CADDY_ADMIN_URL}/id/${domainName}`);
        console.log(`Removed Caddy proxy route for ${domainName}`);
        return true;
    } catch (error) {
        if (error.response?.status === 404) return true; // Already removed
        console.error(`Failed to remove Caddy route for ${domainName}:`, error.message);
        throw error;
    }
}