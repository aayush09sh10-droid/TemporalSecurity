export interface NormalizedAlert {
  wazuhId: string;
  severity: string;
  timestamp: Date;
  ruleId: string;
  description: string;
  sourceIp?: string;
  targetIp?: string;
  mitreTechnique?: string[];
  agentId: string;
  agentName: string;
  rawEvent: any;
}

export class NormalizationService {
  /**
   * Normalizes a raw Wazuh alert into our standard Alert format.
   */
  normalize(rawAlert: any): NormalizedAlert {
    const mitreInfo = rawAlert.rule?.mitre?.id || [];
    
    // Attempt to extract source and target IP from common Wazuh fields
    let sourceIp = rawAlert.data?.srcip || rawAlert.data?.source?.ip;
    let targetIp = rawAlert.agent?.ip || rawAlert.data?.destip || rawAlert.data?.destination?.ip;

    // Default severities mapping based on Wazuh rule levels (0-15)
    let severity = 'LOW';
    const level = rawAlert.rule?.level || 0;
    if (level >= 12) severity = 'CRITICAL';
    else if (level >= 8) severity = 'HIGH';
    else if (level >= 5) severity = 'MEDIUM';

    return {
      wazuhId: rawAlert.id || `wazuh-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      severity,
      timestamp: new Date(rawAlert['@timestamp'] || rawAlert.timestamp || Date.now()),
      ruleId: rawAlert.rule?.id || 'unknown',
      description: rawAlert.rule?.description || 'Unknown event',
      sourceIp,
      targetIp,
      mitreTechnique: Array.isArray(mitreInfo) ? mitreInfo : [mitreInfo].filter(Boolean),
      agentId: rawAlert.agent?.id || 'unknown',
      agentName: rawAlert.agent?.name || 'unknown',
      rawEvent: rawAlert
    };
  }
}
