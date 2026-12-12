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


// import axios from 'axios';

// const CADDY_ADMIN_URL = process.env.CADDY_ADMIN_URL || 'http://localhost:2019';

// export async function initializeCaddy() {
//     try {
//         // Check if srv0 already exists (thanks to --resume in docker-compose)
//         // Only initialize if routes config is empty/null so restarts don't wipe live routes
//         const existing = await axios.get(`${CADDY_ADMIN_URL}/config/apps/http/servers/srv0`).catch(() => null);
//         if (existing && existing.data) {
//             console.log("Caddy base server configuration already active.");
//             return;
//         }

//         await axios.post(`${CADDY_ADMIN_URL}/load`, {
//             apps: {
//                 http: {
//                     servers: {
//                         srv0: {
//                             listen: [":80"],
//                             routes: []
//                             // listen: [":443"], // https runs on port 443 and http on port 80
//                             // routes: [],
//                             // tls_connection_policies: [{}]
//                         }
//                     }
//                 }
//             }
//         });
//         console.log("Caddy base server configuration initialized successfully.");
//     } catch (err) {
//         console.error("Failed to initialize Caddy base configuration:", err.message);
//     }
// }

// export async function registerProjectRoute(subdomain, containerHost, internalPort) {
//     const domainName = `${subdomain.toLowerCase()}.shipflow.in`;

//     const newRoutePayload = {
//         "@id": domainName, // Enables instant DELETE /id/<domainName> during container stop/delete
//         handle: [
//             {
//                 handler: "reverse_proxy",
//                 upstreams: [
//                     { dial: `${containerHost}:${internalPort}` }
//                 ]
//             }
//         ],
//         match: [
//             { host: [domainName] }
//         ],
//         terminal: true
//     };

//     try {
//         // Remove any stale route for this exact subdomain first (idempotency on redeploy)
//         await axios.delete(`${CADDY_ADMIN_URL}/id/${domainName}`).catch(() => {});

//         await axios.post(
//             `${CADDY_ADMIN_URL}/config/apps/http/servers/srv0/routes`,
//             newRoutePayload
//         );

//         console.log(`Reverse proxy registered: http://${domainName} -> http://${containerHost}:${internalPort}`);
//         return true;
//     } catch (error) {
//         console.error(`Failed to register Caddy proxy route for ${domainName}:`, error.message);
//         throw new Error(`Proxy routing provisioning failed: ${error.message}`);
//     }
// }

// // Ready for your upcoming container stop/delete lifecycle APIs!
// export async function removeProjectRoute(subdomain) {
//     const domainName = `${subdomain.toLowerCase()}.shipflow.in`;
//     try {
//         await axios.delete(`${CADDY_ADMIN_URL}/id/${domainName}`);
//         console.log(`Removed Caddy proxy route for ${domainName}`);
//         return true;
//     } catch (error) {
//         if (error.response?.status === 404) return true; // Already removed
//         console.error(`Failed to remove Caddy route for ${domainName}:`, error.message);
//         throw error;
//     }
// }

// import axios from 'axios';

// const CADDY_ADMIN_URL = process.env.CADDY_ADMIN_URL || 'http://localhost:2019';

// export async function initializeCaddy() {
//     try {
//         const existing = await axios.get(`${CADDY_ADMIN_URL}/config/apps/http/servers/srv0`).catch(() => null);
//         if (existing && existing.data) {
//             console.log("Caddy HTTPS server configuration already active.");
//             return;
//         }

//         await axios.post(`${CADDY_ADMIN_URL}/load`, {
//             apps: {
//                 http: {
//                     servers: {
//                         srv0: {
//                             listen: [":443"],
//                             routes: [],
//                             tls_connection_policies: [{}]
//                         }
//                     }
//                 },
//                 tls: {
//                     automation: {
//                         policies: [
//                             {
//                                 subjects: ["*.shipflow.in", "shipflow.in"],
//                                 issuers: [{ module: "internal" }]
//                             }
//                         ]
//                     }
//                 }
//             }
//         });
//         console.log("Caddy HTTPS + internal PKI initialized successfully.");
//     } catch (err) {
//         console.error("Failed to initialize Caddy HTTPS configuration:", err.message);
//     }
// }

// export async function registerProjectRoute(subdomain, containerHost, internalPort) {
//     const domainName = `${subdomain.toLowerCase()}.shipflow.in`;

//     const newRoutePayload = {
//         "@id": domainName,
//         handle: [
//             {
//                 handler: "reverse_proxy",
//                 upstreams: [
//                     { dial: `${containerHost}:${internalPort}` }
//                 ]
//             }
//         ],
//         match: [
//             { host: [domainName] }
//         ],
//         terminal: true
//     };

//     try {
//         await axios.delete(`${CADDY_ADMIN_URL}/id/${domainName}`).catch(() => {});
//         await axios.post(
//             `${CADDY_ADMIN_URL}/config/apps/http/servers/srv0/routes`,
//             newRoutePayload
//         );
//         console.log(`HTTPS reverse proxy registered: https://${domainName} -> http://${containerHost}:${internalPort}`);
//         return true;
//     } catch (error) {
//         console.error(`Failed to register Caddy proxy route for ${domainName}:`, error.message);
//         throw new Error(`Proxy routing provisioning failed: ${error.message}`);
//     }
// }

// export async function removeProjectRoute(subdomain) {
//     const domainName = `${subdomain.toLowerCase()}.shipflow.in`;
//     try {
//         await axios.delete(`${CADDY_ADMIN_URL}/id/${domainName}`);
//         console.log(`Removed Caddy proxy route for ${domainName}`);
//         return true;
//     } catch (error) {
//         if (error.response?.status === 404) return true;
//         console.error(`Failed to remove Caddy route for ${domainName}:`, error.message);
//         throw error;
//     }
// }

import axios from 'axios';

const CADDY_ADMIN_URL = process.env.CADDY_ADMIN_URL || 'http://localhost:2019';

export async function initializeCaddy() {
    try {
        // Check if TLS automation is already loaded so we upgrade older :80-only configs automatically
        const existingTls = await axios.get(`${CADDY_ADMIN_URL}/config/apps/tls`).catch(() => null);
        if (existingTls && existingTls.data) {
            console.log("Caddy HTTPS + internal TLS configuration already active.");
            return;
        }

        await axios.post(`${CADDY_ADMIN_URL}/load`, {
            apps: {
                http: {
                    servers: {
                        srv0: {
                            listen: [":443"],
                            routes: [
                                {
                                    "@id": "shipflow-wildcard-fallback",
                                    match: [{ host: ["*.shipflow.in"] }],
                                    handle: [
                                        {
                                            handler: "static_response",
                                            status_code: 404,
                                            body: "ShipFlow: No project mapped to this subdomain"
                                        }
                                    ]
                                }
                            ],
                            tls_connection_policies: [{}]
                        }
                    }
                },
                tls: {
                    automation: {
                        on_demand: {
                            permission: {
                                module: "http",
                                endpoint: "http://localhost:2019/config/"
                            }
                        },
                        policies: [
                            {
                                subjects: ["*.shipflow.in", "shipflow.in"],
                                issuers: [{ module: "internal" }],
                                on_demand: true
                            }
                        ]
                    }
                }
            }
        });
        console.log("Caddy HTTPS + on-demand internal PKI initialized successfully.");
    } catch (err) {
        console.error("Failed to initialize Caddy HTTPS configuration:", err.message);
    }
}

export async function registerProjectRoute(subdomain, containerHost, internalPort) {
    const domainName = `${subdomain.toLowerCase()}.shipflow.in`;

    const newRoutePayload = {
        "@id": domainName,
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
        // Remove stale route if redeploying
        await axios.delete(`${CADDY_ADMIN_URL}/id/${domainName}`).catch(() => {});

        // Insert at index 0 so specific subdomains match BEFORE the *.shipflow.in fallback route
        await axios.post(
            `${CADDY_ADMIN_URL}/config/apps/http/servers/srv0/routes/0`,
            newRoutePayload
        );
        console.log(`HTTPS reverse proxy registered: https://${domainName} -> http://${containerHost}:${internalPort}`);
        return true;
    } catch (error) {
        console.error(`Failed to register Caddy proxy route for ${domainName}:`, error.message);
        throw new Error(`Proxy routing provisioning failed: ${error.message}`);
    }
}

export async function removeProjectRoute(subdomain) {
    const domainName = `${subdomain.toLowerCase()}.shipflow.in`;
    try {
        await axios.delete(`${CADDY_ADMIN_URL}/id/${domainName}`);
        console.log(`Removed Caddy proxy route for ${domainName}`);
        return true;
    } catch (error) {
        if (error.response?.status === 404) return true;
        console.error(`Failed to remove Caddy route for ${domainName}:`, error.message);
        throw error;
    }
}