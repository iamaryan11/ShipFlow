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