@description('Azure region for all resources.')
param location string = resourceGroup().location

@description('Short lowercase prefix used in globally scoped resource names.')
@minLength(3)
@maxLength(18)
param namePrefix string

@description('Environment name such as dev, test, or prod.')
@allowed([
  'dev'
  'test'
  'prod'
])
param environment string

@description('Object ID of the operator or workload identity granted Key Vault Secrets Officer.')
param administratorObjectId string

@description('Azure tenant ID.')
param tenantId string = subscription().tenantId

@description('Tags applied to all resources.')
param tags object = {}

var suffix = uniqueString(resourceGroup().id, namePrefix, environment)
var commonTags = union(tags, {
  application: 'ado-voice-copilot'
  environment: environment
  managedBy: 'bicep'
})

resource speech 'Microsoft.CognitiveServices/accounts@2024-10-01' = {
  name: toLower('${namePrefix}-${environment}-speech-${suffix}')
  location: location
  tags: commonTags
  kind: 'SpeechServices'
  sku: {
    name: 'S0'
  }
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    publicNetworkAccess: 'Enabled'
    customSubDomainName: toLower('${namePrefix}-${environment}-${suffix}')
    networkAcls: {
      defaultAction: 'Allow'
    }
  }
}

resource keyVault 'Microsoft.KeyVault/vaults@2024-11-01' = {
  name: toLower('${namePrefix}-${environment}-kv-${suffix}')
  location: location
  tags: commonTags
  properties: {
    tenantId: tenantId
    sku: {
      family: 'A'
      name: 'standard'
    }
    enableRbacAuthorization: true
    enablePurgeProtection: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 90
    publicNetworkAccess: 'Enabled'
  }
}

resource secretsOfficer 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(keyVault.id, administratorObjectId, 'Key Vault Secrets Officer')
  scope: keyVault
  properties: {
    principalId: administratorObjectId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId(
      'Microsoft.Authorization/roleDefinitions',
      'b86a8fe4-44ce-4948-aee5-eccb2c155cd7'
    )
  }
}

resource logAnalytics 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: '${namePrefix}-${environment}-logs'
  location: location
  tags: commonTags
  properties: {
    features: {
      enableLogAccessUsingOnlyResourcePermissions: true
    }
    retentionInDays: 30
  }
}

resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: '${namePrefix}-${environment}-appi'
  location: location
  tags: commonTags
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: logAnalytics.id
    DisableLocalAuth: true
    IngestionMode: 'LogAnalytics'
  }
}

output speechAccountName string = speech.name
output speechEndpoint string = speech.properties.endpoint
output keyVaultName string = keyVault.name
output applicationInsightsName string = appInsights.name
output applicationInsightsConnectionString string = appInsights.properties.ConnectionString

