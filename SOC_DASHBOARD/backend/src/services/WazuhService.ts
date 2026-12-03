import axios from 'axios';
import https from 'https';
import dotenv from 'dotenv';
dotenv.config();

export class WazuhService {
  private baseUrl: string;
  private token: string | null = null;
  private httpsAgent: https.Agent;

  constructor() {
    const host = process.env.WAZUH_HOST || '192.168.252.9';
    const port = process.env.WAZUH_PORT || '55000';
    this.baseUrl = `https://${host}:${port}`;
    this.httpsAgent = new https.Agent({ rejectUnauthorized: false });
  }

  async authenticate(): Promise<string> {
    const username = process.env.WAZUH_USERNAME;
    const password = process.env.WAZUH_PASSWORD;
    if (!username || !password) throw new Error('WAZUH_USERNAME or WAZUH_PASSWORD missing');
    const authHeader = Buffer.from(`${username}:${password}`).toString('base64');
    try {
      const response = await axios.post(`${this.baseUrl}/security/user/authenticate`, null, {
        headers: { Authorization: `Basic ${authHeader}` },
        httpsAgent: this.httpsAgent
      });
      this.token = response.data.data.token;
      return this.token as string;
    } catch (error: any) {
      throw new Error(`Failed to authenticate with Wazuh API: ${error.message}`);
    }
  }

  private async getAuthToken(): Promise<string> {
    if (!this.token) await this.authenticate();
    return this.token as string;
  }

  async getManagerInfo(): Promise<any> {
    try {
      const token = await this.getAuthToken();
      // Wazuh 5 removed GET /manager/info; the API root returns manager/API metadata.
      const response = await axios.get(`${this.baseUrl}/`, {
        headers: { Authorization: `Bearer ${token}` },
        httpsAgent: this.httpsAgent
      });
      return response.data.data;
    } catch (error: any) {
      if (error.response?.status === 401) {
        this.token = null;
        return this.getManagerInfo();
      }
      throw error;
    }
  }

  async getAgents(): Promise<any> {
    try {
      const token = await this.getAuthToken();
      const response = await axios.get(`${this.baseUrl}/agents`, {
        headers: { Authorization: `Bearer ${token}` },
        httpsAgent: this.httpsAgent
      });
      return response.data.data.affected_items;
    } catch (error: any) {
      if (error.response?.status === 401) {
        this.token = null;
        return this.getAgents();
      }
      throw error;
    }
  }

  async fetchRecentAlerts(since: Date): Promise<any[]> {
    const host = process.env.WAZUH_HOST || '192.168.252.9';
    const indexerUsername = process.env.INDEXER_USERNAME;
    const indexerPassword = process.env.INDEXER_PASSWORD;

    if (!indexerUsername || !indexerPassword) throw new Error('INDEXER creds missing');

    const indexerUrl = `https://${host}:9200/wazuh-alerts-*/_search`;
    const authHeader = Buffer.from(`${indexerUsername}:${indexerPassword}`).toString('base64');
    
    const query = {
      query: { range: { "@timestamp": { gt: since.toISOString() } } },
      sort: [ { "@timestamp": { order: "asc" } } ],
      size: 1000
    };

    const response = await axios.post(indexerUrl, query, {
      headers: { Authorization: `Basic ${authHeader}` },
      httpsAgent: this.httpsAgent,
      timeout: 10000
    });

    return response.data.hits.hits;
  }
}
