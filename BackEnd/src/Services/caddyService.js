import axios from 'axios';
const CADDY_ADMIN_URL = 'http://localhost:2019';
export async function initializeCaddy() {
    try {
        // yhn pr humne initialize krdia, for srv0 and port 80 with an empty array so that we dont get null and 500 error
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
    } catch (error) {
        console.error("Failed to initialize Caddy baseline configuration:", error.message);
    }
}

export async function registerProjectRoute(subdomain, targetPort) {
    const domainName = `${subdomain.toLowerCase()}.shipflow.in`;

    const newRoutePayload = {
        handle: [
            {
                handler: "reverse_proxy",
                upstreams: [
                    {
                        dial: `127.0.0.1:${targetPort}`
                    }
                ]
            }
        ],
        match: [
            {
                host: [domainName]
            }
        ],
        terminal: true
    };

    try {
        await axios.post(
            `${CADDY_ADMIN_URL}/config/apps/http/servers/srv0/routes`,
            newRoutePayload
        );

        console.log(` Reverse proxy registered: http://${domainName} -> internal port ${targetPort}`);
        return true;
    } catch (error) {
        console.error(` Failed to register Caddy proxy route for ${domainName}:`, error.message);
        throw new Error(`Proxy routing provisioning failed: ${error.message}`);
    }
}