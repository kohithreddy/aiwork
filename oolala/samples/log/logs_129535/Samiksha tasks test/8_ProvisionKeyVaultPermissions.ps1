$ErrorActionPreference="Stop";
            Login-AzureRmAccount -SubscriptionId 2019bf94-f7a4-4895-aba7-390ae413e874;
            $spn=(Get-AzureRmADServicePrincipal -SPN 4c1129d1-73f3-40f6-9759-23042ec4ee4f);
            $spnObjectId=$spn.Id;
            Set-AzureRmKeyVaultAccessPolicy -VaultName barcakeyvault -ObjectId $spnObjectId -PermissionsToSecrets get,list;